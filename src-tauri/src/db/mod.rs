pub mod backup;
pub mod categories;
pub mod settings;
pub mod todos;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, ErrorCode, OptionalExtension, params};
use serde_json::Value;

use crate::error::{AppError, AppResult};
use crate::models::{
    AppSettings, BootstrapPayload, Category, CreateCategoryInput, CreateTodoInput, Subtask, Todo,
    UpdateCategoryInput, UpdateSubtaskInput, UpdateTodoInput,
};

pub const SCHEMA_VERSION: i32 = 6;

#[derive(Debug, Clone)]
pub struct ReminderTodoRow {
    pub id: String,
    pub title: String,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
}

pub struct SystemCounts {
    pub active_todos: i64,
    pub completed_todos: i64,
    pub trashed_todos: i64,
    pub categories_count: i64,
    pub trashed_categories: i64,
}

pub struct AppDatabase {
    conn: Mutex<Connection>,
    db_path: PathBuf,
}

impl AppDatabase {
    pub fn open(
        db_path: PathBuf,
        initial_locale: Option<&str>,
        installer_locale: Option<&str>,
    ) -> AppResult<Self> {
        if let Some(parent) = db_path.parent()
            && !parent.as_os_str().is_empty()
        {
            fs::create_dir_all(parent)?;
        }

        let conn = open_connection_with_recovery(&db_path)?;

        let resolved_initial = initial_locale
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|l| settings::resolve_system_language(l, "en"))
            .unwrap_or_else(|| "en".to_string());
        seed_default_settings(&conn, &resolved_initial)?;

        if let Some(raw_setup) = installer_locale.map(str::trim).filter(|s| !s.is_empty()) {
            let setup_lang = settings::resolve_system_language(raw_setup, "en");
            if settings::is_valid_language_code(&setup_lang) {
                conn.execute(
                    "INSERT OR REPLACE INTO settings (key, value) VALUES ('language', ?1)",
                    params![setup_lang],
                )?;
            }
        }

        Ok(Self {
            conn: Mutex::new(conn),
            db_path,
        })
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        configure_and_migrate(&conn, true)?;
        seed_default_settings(&conn, "tr")?;
        Ok(Self {
            conn: Mutex::new(conn),
            db_path: PathBuf::from(":memory:"),
        })
    }

    pub fn db_path(&self) -> &Path {
        &self.db_path
    }

    pub fn db_size_bytes(&self) -> u64 {
        if self.db_path.as_os_str() == ":memory:" {
            return 0;
        }
        let mut total = 0u64;
        if let Ok(meta) = fs::metadata(&self.db_path) {
            total += meta.len();
        }
        let mut wal = self.db_path.as_os_str().to_os_string();
        wal.push("-wal");
        if let Ok(meta) = fs::metadata(PathBuf::from(wal)) {
            total += meta.len();
        }
        total
    }

    pub fn schema_version(&self) -> AppResult<i32> {
        let conn = self.lock_conn()?;
        let v: i32 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
        Ok(v)
    }

    pub fn read_raw_setting(&self, key: &str) -> AppResult<Option<String>> {
        let conn = self.lock_conn()?;
        let val: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |r| r.get(0),
            )
            .optional()?;
        Ok(val.filter(|s| !s.is_empty()))
    }

    pub fn read_raw_settings_batch(
        &self,
        keys: &[&str],
    ) -> AppResult<std::collections::HashMap<String, String>> {
        let mut out = std::collections::HashMap::with_capacity(keys.len());
        if keys.is_empty() {
            return Ok(out);
        }
        let conn = self.lock_conn()?;
        let placeholders = std::iter::repeat_n("?", keys.len())
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!("SELECT key, value FROM settings WHERE key IN ({placeholders})");
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(keys.iter().copied()), |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
        })?;
        for row in rows {
            let (k, v) = row?;
            if !v.is_empty() {
                out.insert(k, v);
            }
        }
        Ok(out)
    }

    pub fn write_raw_settings_tx(&self, entries: &[(&str, Option<&str>)]) -> AppResult<()> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        for &(k, v) in entries {
            match v {
                Some(val) => {
                    tx.execute(
                        "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
                        params![k, val],
                    )?;
                }
                None => {
                    tx.execute("DELETE FROM settings WHERE key = ?1", params![k])?;
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn get_settings(&self) -> AppResult<AppSettings> {
        let conn = self.lock_conn()?;
        settings::read_settings_from_db(&conn)
    }

    pub fn update_settings(&self, patch: &Value) -> AppResult<AppSettings> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        settings::apply_settings_patch_to_db(&tx, patch)?;
        tx.commit()?;
        settings::read_settings_from_db(&conn)
    }

    pub fn get_bootstrap(&self) -> AppResult<BootstrapPayload> {
        let conn = self.lock_conn()?;
        build_bootstrap(&conn)
    }

    /// Lightweight read-only query exclusively for the Rust NLP classifier & spellchecker:
    /// avoids loading subtasks, settings, and trashed records on live keystroke parsing.
    pub fn get_nlp_corpus(&self) -> AppResult<(Vec<Category>, Vec<Todo>)> {
        let conn = self.lock_conn()?;
        let mut cat_stmt = conn.prepare(
            "SELECT id, name, color, pinned, sort_order, created_at
             FROM categories
             WHERE deleted_at IS NULL
             ORDER BY sort_order ASC, created_at ASC",
        )?;
        let categories: Vec<Category> = cat_stmt
            .query_map([], |r| {
                Ok(Category {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    color: r.get(2)?,
                    pinned: r.get::<_, i64>(3)? != 0,
                    sort_order: r.get(4)?,
                    created_at: r.get(5)?,
                    deleted_at: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut todo_stmt = conn.prepare(
            "SELECT id, title, notes, completed, important, pinned, priority,
                    start_date, due_date, due_time, tags, category_id, sort_order,
                    created_at, updated_at
             FROM todos
             WHERE deleted_at IS NULL
             ORDER BY updated_at DESC
             LIMIT 1000",
        )?;
        let todos: Vec<Todo> = todo_stmt
            .query_map([], |r| {
                let tags_raw: String = r.get::<_, Option<String>>(10)?.unwrap_or_default();
                let tags: Vec<String> = serde_json::from_str(&tags_raw).unwrap_or_default();
                Ok(Todo {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    notes: r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                    completed: r.get::<_, i64>(3)? != 0,
                    important: r.get::<_, i64>(4)? != 0,
                    pinned: r.get::<_, i64>(5)? != 0,
                    priority: r.get(6)?,
                    start_date: r.get(7)?,
                    due_date: r.get(8)?,
                    due_time: r.get(9)?,
                    tags,
                    category_id: r.get(11)?,
                    sort_order: r.get(12)?,
                    created_at: r.get(13)?,
                    updated_at: r.get(14)?,
                    deleted_at: None,
                    subtasks: Vec::new(),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok((categories, todos))
    }

    /// Narrow read-only query exclusively for `ReminderScheduler`: avoids loading notes,
    /// JSON tags, subtasks, categories, and trashed records on every reminder evaluation.
    pub fn get_reminder_candidates(&self) -> AppResult<(Vec<ReminderTodoRow>, AppSettings)> {
        let conn = self.lock_conn()?;
        let settings = settings::read_settings_from_db(&conn)?;
        let mut stmt = conn.prepare(
            "SELECT id, title, start_date, due_date, due_time
             FROM todos
             WHERE deleted_at IS NULL
               AND completed = 0
               AND (
                 (due_date IS NOT NULL AND due_date != '')
                 OR (start_date IS NOT NULL AND start_date != '')
               )",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ReminderTodoRow {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    start_date: r.get(2)?,
                    due_date: r.get(3)?,
                    due_time: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok((rows, settings))
    }

    pub fn has_trashed_items(&self) -> bool {
        let Ok(conn) = self.lock_conn() else {
            return false;
        };
        conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM todos WHERE deleted_at IS NOT NULL)
                 OR EXISTS(SELECT 1 FROM categories WHERE deleted_at IS NOT NULL)",
            [],
            |r| r.get::<_, i64>(0),
        )
        .unwrap_or(0)
            != 0
    }

    pub fn shrink_memory(&self) {
        if let Ok(conn) = self.lock_conn() {
            let _ = conn.execute_batch("PRAGMA shrink_memory;");
        }
    }

    pub fn get_system_counts(&self) -> AppResult<SystemCounts> {
        let conn = self.lock_conn()?;
        let (active_todos, completed_todos, trashed_todos): (i64, i64, i64) = conn.query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN deleted_at IS NULL AND completed = 0 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN deleted_at IS NULL AND completed = 1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END), 0)
             FROM todos",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        let (categories_count, trashed_categories): (i64, i64) = conn.query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END), 0)
             FROM categories",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        Ok(SystemCounts {
            active_todos,
            completed_todos,
            trashed_todos,
            categories_count,
            trashed_categories,
        })
    }

    pub fn get_active_todos_light(&self) -> AppResult<Vec<Todo>> {
        let conn = self.lock_conn()?;
        todos::get_active_todos_light(&conn)
    }

    pub fn create_category(&self, input: CreateCategoryInput) -> AppResult<Category> {
        let mut conn = self.lock_conn()?;
        categories::create_category(&mut conn, input)
    }

    pub fn update_category(
        &self,
        id: &str,
        patch: UpdateCategoryInput,
    ) -> AppResult<Option<Category>> {
        let mut conn = self.lock_conn()?;
        categories::update_category(&mut conn, id, patch)
    }

    pub fn soft_delete_category(&self, id: &str) -> AppResult<Option<Category>> {
        let conn = self.lock_conn()?;
        categories::soft_delete_category(&conn, id)
    }

    pub fn restore_category(&self, id: &str) -> AppResult<Option<Category>> {
        let conn = self.lock_conn()?;
        categories::restore_category(&conn, id)
    }

    pub fn permanent_delete_category(&self, id: &str) -> AppResult<bool> {
        let conn = self.lock_conn()?;
        categories::permanent_delete_category(&conn, id)
    }

    pub fn reorder_categories(&self, ordered_ids: &[String]) -> AppResult<()> {
        let mut conn = self.lock_conn()?;
        categories::reorder_categories(&mut conn, ordered_ids)
    }

    pub fn create_todo(&self, input: CreateTodoInput) -> AppResult<Todo> {
        let mut conn = self.lock_conn()?;
        todos::create_todo(&mut conn, input)
    }

    pub fn update_todo(&self, id: &str, patch: UpdateTodoInput) -> AppResult<Option<Todo>> {
        let mut conn = self.lock_conn()?;
        todos::update_todo(&mut conn, id, patch)
    }

    pub fn soft_delete_todo(&self, id: &str) -> AppResult<Option<Todo>> {
        let conn = self.lock_conn()?;
        todos::soft_delete_todo(&conn, id)
    }

    pub fn restore_todo(&self, id: &str) -> AppResult<Option<Todo>> {
        let conn = self.lock_conn()?;
        todos::restore_todo(&conn, id)
    }

    pub fn permanent_delete_todo(&self, id: &str) -> AppResult<bool> {
        let conn = self.lock_conn()?;
        todos::permanent_delete_todo(&conn, id)
    }

    pub fn clear_completed(&self, category_id: Option<&str>) -> AppResult<Vec<Todo>> {
        let mut conn = self.lock_conn()?;
        todos::clear_completed(&mut conn, category_id)
    }

    pub fn reorder_todos(&self, ordered_ids: &[String]) -> AppResult<()> {
        let mut conn = self.lock_conn()?;
        todos::reorder_todos(&mut conn, ordered_ids)
    }

    pub fn empty_trash(&self) -> AppResult<(usize, usize)> {
        let mut conn = self.lock_conn()?;
        todos::empty_trash(&mut conn)
    }

    pub fn restore_all_trash(&self, scope: &str) -> AppResult<(usize, usize, BootstrapPayload)> {
        let mut conn = self.lock_conn()?;
        let (todos_n, cats_n) = todos::restore_all_trash(&mut conn, scope)?;
        let snap = build_bootstrap(&conn)?;
        Ok((todos_n, cats_n, snap))
    }

    pub fn purge_expired_trash(&self, max_age_days: i32) -> AppResult<(usize, usize)> {
        let mut conn = self.lock_conn()?;
        todos::purge_expired_trash(&mut conn, max_age_days)
    }

    pub fn create_subtask(&self, todo_id: &str, title: &str) -> AppResult<Option<Subtask>> {
        let mut conn = self.lock_conn()?;
        todos::create_subtask(&mut conn, todo_id, title)
    }

    pub fn update_subtask(
        &self,
        id: &str,
        patch: UpdateSubtaskInput,
    ) -> AppResult<Option<Subtask>> {
        let mut conn = self.lock_conn()?;
        todos::update_subtask(&mut conn, id, patch)
    }

    pub fn delete_subtask(&self, id: &str) -> AppResult<bool> {
        let mut conn = self.lock_conn()?;
        todos::delete_subtask(&mut conn, id)
    }

    pub fn export_backup(&self) -> AppResult<(String, String)> {
        let snapshot = self.get_bootstrap()?;
        backup::build_export_backup(&snapshot)
    }

    pub fn import_backup(&self, payload: &Value) -> AppResult<BootstrapPayload> {
        let mut conn = self.lock_conn()?;
        backup::import_backup_tx(&mut conn, payload)?;
        build_bootstrap(&conn)
    }

    pub fn reset_all_data(&self, reset_settings: bool) -> AppResult<BootstrapPayload> {
        let mut conn = self.lock_conn()?;
        let current_lang = settings::read_settings_from_db(&conn)?.language;
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM subtasks", [])?;
        tx.execute("DELETE FROM todos", [])?;
        tx.execute("DELETE FROM categories", [])?;
        if reset_settings {
            tx.execute("DELETE FROM settings", [])?;
            seed_reset_settings_in_tx(&tx, &current_lang)?;
        }
        tx.commit()?;
        build_bootstrap(&conn)
    }

    pub fn reset_settings_only(&self) -> AppResult<BootstrapPayload> {
        let mut conn = self.lock_conn()?;
        let current_lang = settings::read_settings_from_db(&conn)?.language;
        let tx = conn.transaction()?;
        // Preserve all tasks, subtasks, categories, trash, language, onboarding, and App Lock security keys.
        tx.execute("DELETE FROM settings WHERE key NOT LIKE 'appLock%'", [])?;
        seed_reset_settings_in_tx(&tx, &current_lang)?;
        tx.commit()?;
        build_bootstrap(&conn)
    }

    /// Runs official SQLite query-planner maintenance (`PRAGMA optimize`) and checkpoints
    /// the WAL file cleanly on graceful shutdown so the `-wal` sidecar stays at 0 bytes
    /// and subsequent cold startups open immediately without replay overhead.
    pub fn optimize_and_checkpoint_on_shutdown(&self) {
        let Ok(conn) = self.lock_conn() else {
            return;
        };
        let _ = conn.execute_batch("PRAGMA optimize;");
        if self.db_path.as_os_str() != ":memory:"
            && conn
                .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
                .is_err()
        {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(PASSIVE);");
        }
    }

    fn lock_conn(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Internal("Database mutex poisoned".to_string()))
    }
}

fn build_bootstrap(conn: &Connection) -> AppResult<BootstrapPayload> {
    Ok(BootstrapPayload {
        categories: categories::get_active_categories(conn)?,
        todos: todos::get_active_todos(conn)?,
        trashed_categories: categories::get_trashed_categories(conn)?,
        trashed_todos: todos::get_trashed_todos(conn)?,
        settings: settings::read_settings_from_db(conn)?,
    })
}

const DEFAULT_OCEAN_GRADIENT_JSON: &str =
    r##"{"from":"#3b82f6","to":"#14b8a6","stops":["#3b82f6","#14b8a6"],"angle":135}"##;

fn seed_reset_settings_in_tx(tx: &Connection, current_lang: &str) -> AppResult<()> {
    let defaults = [
        ("themeMode", "system"),
        ("themeId", "gradient"),
        ("windowBackdrop", "acrylic"),
        ("themeGradient", DEFAULT_OCEAN_GRADIENT_JSON),
        ("sidebarCollapsed", "0"),
        ("themeCustomized", "0"),
        ("language", current_lang),
        ("autoUpdateCheck", "1"),
        ("onedriveAutoSync", "0"),
        ("onedriveCustomPath", ""),
        ("onboardingCompleted", "1"),
    ];
    for (k, v) in defaults {
        tx.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            params![k, v],
        )?;
    }
    Ok(())
}

fn seed_default_settings(conn: &Connection, initial_locale: &str) -> AppResult<()> {
    let safe_locale = if initial_locale.trim().is_empty() {
        "en"
    } else {
        initial_locale.trim()
    };
    let core_defaults = [
        ("themeMode", "system"),
        ("themeId", "gradient"),
        ("sidebarCollapsed", "0"),
        ("themeCustomized", "0"),
        ("language", safe_locale),
        ("autoUpdateCheck", "1"),
        ("onedriveAutoSync", "0"),
        ("onedriveCustomPath", ""),
        ("onboardingCompleted", "0"),
    ];
    // Fast read-only check: skip SQLite write-lock acquisitions entirely on existing installations!
    // Only seed default Ocean + Acrylic theme keys when `themeId` does not yet exist (brand-new DB)
    // so existing upgraded user installations preserve their exact saved theme untouched.
    let existing_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM settings WHERE key IN (
            'themeMode', 'themeId', 'sidebarCollapsed', 'themeCustomized',
            'language', 'autoUpdateCheck', 'onedriveAutoSync', 'onedriveCustomPath',
            'onboardingCompleted'
        )",
        [],
        |r| r.get(0),
    )?;
    if existing_count >= core_defaults.len() as i64 {
        return Ok(());
    }
    let has_existing_theme: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM settings WHERE key = 'themeId')",
            [],
            |r| r.get::<_, i64>(0),
        )
        .unwrap_or(0)
        != 0;
    let mut stmt = conn.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?1, ?2)")?;
    for (k, v) in core_defaults {
        stmt.execute(params![k, v])?;
    }
    if !has_existing_theme {
        stmt.execute(params!["windowBackdrop", "acrylic"])?;
        stmt.execute(params!["themeGradient", DEFAULT_OCEAN_GRADIENT_JSON])?;
    }
    Ok(())
}

pub fn is_genuine_sqlite_corruption(err: &rusqlite::Error) -> bool {
    if let rusqlite::Error::SqliteFailure(ffi_err, msg) = err {
        if matches!(
            ffi_err.code,
            ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase
        ) {
            return true;
        }
        if let Some(m) = msg {
            let lower = m.to_ascii_lowercase();
            if lower.contains("database disk image is malformed")
                || lower.contains("file is not a database")
            {
                return true;
            }
        }
    }
    let lower = err.to_string().to_ascii_lowercase();
    lower.contains("database disk image is malformed") || lower.contains("file is not a database")
}

fn open_connection_with_recovery(db_path: &Path) -> AppResult<Connection> {
    let try_open = || -> Result<Connection, rusqlite::Error> {
        let conn = Connection::open(db_path)?;
        configure_and_migrate(&conn, false)?;
        Ok(conn)
    };

    match try_open() {
        Ok(conn) => Ok(conn),
        Err(err) => {
            if !is_genuine_sqlite_corruption(&err) {
                return Err(AppError::Database(err.to_string()));
            }
            let ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_millis())
                .unwrap_or(0);
            let mut backup_os = db_path.as_os_str().to_os_string();
            backup_os.push(format!(".corrupt-{ts}.bak"));
            let backup_path = PathBuf::from(backup_os);
            let renamed_ok = if db_path.exists() {
                fs::rename(db_path, &backup_path).is_ok()
            } else {
                true
            };
            if renamed_ok {
                for suffix in ["-wal", "-shm"] {
                    let mut sidecar = db_path.as_os_str().to_os_string();
                    sidecar.push(suffix);
                    let _ = fs::remove_file(PathBuf::from(sidecar));
                }
            }
            let conn = try_open()?;
            Ok(conn)
        }
    }
}

fn table_has_column(conn: &Connection, table: &str, col_name: &str) -> rusqlite::Result<bool> {
    let sql = format!("PRAGMA table_info({table})");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |row| row.get::<_, String>(1))?;
    for col in rows {
        if col? == col_name {
            return Ok(true);
        }
    }
    Ok(false)
}

fn configure_and_migrate(conn: &Connection, in_memory: bool) -> rusqlite::Result<()> {
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.pragma_update(None, "busy_timeout", 5000)?;
    conn.pragma_update(None, "cache_size", -4000)?;
    conn.pragma_update(None, "temp_store", "MEMORY")?;
    if !in_memory {
        let _ = conn.pragma_update(None, "mmap_size", 16_777_216);
    }

    let current_version: i32 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    if current_version >= SCHEMA_VERSION {
        // Run real FTS5 inverted-index integrity check (external-content COUNT(*) always matches todos)
        if conn
            .execute_batch("INSERT INTO todos_fts(todos_fts) VALUES('integrity-check');")
            .is_err()
        {
            let _ = conn.execute_batch("INSERT INTO todos_fts(todos_fts) VALUES('rebuild');");
        }
        return Ok(());
    }

    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            color TEXT NOT NULL DEFAULT '#2563eb',
            pinned INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            deleted_at TEXT DEFAULT NULL
        );

        CREATE TABLE IF NOT EXISTS todos (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            completed INTEGER NOT NULL DEFAULT 0,
            important INTEGER NOT NULL DEFAULT 0,
            pinned INTEGER NOT NULL DEFAULT 0,
            priority TEXT NOT NULL DEFAULT 'normal',
            start_date TEXT DEFAULT NULL,
            due_date TEXT,
            due_time TEXT DEFAULT NULL,
            tags TEXT NOT NULL DEFAULT '[]',
            category_id TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            deleted_at TEXT DEFAULT NULL,
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS subtasks (
            id TEXT PRIMARY KEY,
            todo_id TEXT NOT NULL,
            title TEXT NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (todo_id) REFERENCES todos(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_todos_category ON todos(category_id);
        CREATE INDEX IF NOT EXISTS idx_subtasks_todo ON subtasks(todo_id);",
    )?;

    if !table_has_column(conn, "categories", "deleted_at")? {
        conn.execute_batch("ALTER TABLE categories ADD COLUMN deleted_at TEXT DEFAULT NULL;")?;
    }
    if !table_has_column(conn, "categories", "pinned")? {
        conn.execute_batch("ALTER TABLE categories ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;")?;
    }
    if !table_has_column(conn, "todos", "deleted_at")? {
        conn.execute_batch("ALTER TABLE todos ADD COLUMN deleted_at TEXT DEFAULT NULL;")?;
    }
    if !table_has_column(conn, "todos", "pinned")? {
        conn.execute_batch("ALTER TABLE todos ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;")?;
    }
    if !table_has_column(conn, "todos", "start_date")? {
        conn.execute_batch("ALTER TABLE todos ADD COLUMN start_date TEXT DEFAULT NULL;")?;
    }
    if !table_has_column(conn, "todos", "due_time")? {
        conn.execute_batch("ALTER TABLE todos ADD COLUMN due_time TEXT DEFAULT NULL;")?;
    }
    if !table_has_column(conn, "todos", "tags")? {
        conn.execute_batch("ALTER TABLE todos ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';")?;
    }

    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_categories_deleted ON categories(deleted_at);
         CREATE INDEX IF NOT EXISTS idx_todos_deleted ON todos(deleted_at);
         CREATE INDEX IF NOT EXISTS idx_todos_active_order
           ON todos(pinned DESC, sort_order ASC, created_at DESC)
           WHERE deleted_at IS NULL;
         CREATE INDEX IF NOT EXISTS idx_todos_active_schedule
           ON todos(deleted_at, completed, due_date);
         CREATE INDEX IF NOT EXISTS idx_categories_active_order
           ON categories(pinned DESC, sort_order ASC, created_at ASC)
           WHERE deleted_at IS NULL;

         CREATE VIRTUAL TABLE IF NOT EXISTS todos_fts USING fts5(
           title,
           notes,
           tags,
           content='todos',
           content_rowid='rowid',
           tokenize='unicode61'
         );

         CREATE TRIGGER IF NOT EXISTS todos_fts_ai AFTER INSERT ON todos BEGIN
           INSERT INTO todos_fts(rowid, title, notes, tags)
           VALUES (new.rowid, new.title, new.notes, new.tags);
         END;

         CREATE TRIGGER IF NOT EXISTS todos_fts_ad AFTER DELETE ON todos BEGIN
           INSERT INTO todos_fts(todos_fts, rowid, title, notes, tags)
           VALUES ('delete', old.rowid, old.title, old.notes, old.tags);
         END;

         DROP TRIGGER IF EXISTS todos_fts_au;
         CREATE TRIGGER todos_fts_au AFTER UPDATE OF title, notes, tags ON todos BEGIN
           INSERT INTO todos_fts(todos_fts, rowid, title, notes, tags)
           VALUES ('delete', old.rowid, old.title, old.notes, old.tags);
           INSERT INTO todos_fts(rowid, title, notes, tags)
           VALUES (new.rowid, new.title, new.notes, new.tags);
         END;",
    )?;

    let _ = conn.execute_batch("INSERT INTO todos_fts(todos_fts) VALUES('rebuild');");
    conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::tempdir;

    #[test]
    fn opens_legacy_v5_database_without_data_loss() {
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("agendamea.db");

        // Create a real legacy v5 database exactly as an older user installation would have
        {
            let conn = Connection::open(&db_path).unwrap();
            conn.execute_batch(
                "PRAGMA journal_mode = WAL;
                 CREATE TABLE categories (
                   id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#2563eb',
                   pinned INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0,
                   created_at TEXT NOT NULL, deleted_at TEXT DEFAULT NULL
                 );
                 CREATE TABLE todos (
                   id TEXT PRIMARY KEY, title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
                   completed INTEGER NOT NULL DEFAULT 0, important INTEGER NOT NULL DEFAULT 0,
                   pinned INTEGER NOT NULL DEFAULT 0, priority TEXT NOT NULL DEFAULT 'normal',
                   start_date TEXT DEFAULT NULL, due_date TEXT, due_time TEXT DEFAULT NULL,
                   tags TEXT NOT NULL DEFAULT '[]', category_id TEXT,
                   sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
                   updated_at TEXT NOT NULL, deleted_at TEXT DEFAULT NULL
                 );
                 CREATE TABLE subtasks (
                   id TEXT PRIMARY KEY, todo_id TEXT NOT NULL, title TEXT NOT NULL,
                   completed INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0
                 );
                 CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                 INSERT INTO categories VALUES ('cat-1', 'Work', '#2563eb', 1, 0, '2026-01-01T00:00:00.000Z', NULL);
                 INSERT INTO todos VALUES ('todo-1', 'Legacy Task', 'Keep me', 0, 1, 0, 'high', NULL, '2026-12-31', '14:30', '[\"urgent\"]', 'cat-1', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', NULL);
                 INSERT INTO subtasks VALUES ('sub-1', 'todo-1', 'Step 1', 1, 0);
                 INSERT INTO settings VALUES ('themeId', 'obsidian');
                 INSERT INTO settings VALUES ('language', 'en');
                 PRAGMA user_version = 5;",
            )
            .unwrap();
        }

        let db = AppDatabase::open(db_path, None, None).unwrap();
        assert_eq!(db.schema_version().unwrap(), SCHEMA_VERSION);
        let snap = db.get_bootstrap().unwrap();
        assert_eq!(snap.categories.len(), 1);
        assert_eq!(snap.categories[0].name, "Work");
        assert_eq!(snap.todos.len(), 1);
        assert_eq!(snap.todos[0].title, "Legacy Task");
        assert_eq!(snap.todos[0].subtasks.len(), 1);
        assert_eq!(snap.settings.theme_id, "palette-black");
        assert_eq!(snap.settings.language, "en");
    }

    #[test]
    fn quarantines_corrupt_database_and_refuses_non_corruption_directory_error() {
        let dir = tempdir().unwrap();
        let corrupt_path = dir.path().join("corrupt.db");
        fs::write(
            &corrupt_path,
            b"THIS IS NOT A VALID SQLITE DATABASE FILE!!!",
        )
        .unwrap();

        let db = AppDatabase::open(corrupt_path.clone(), Some("tr"), None).unwrap();
        assert_eq!(db.schema_version().unwrap(), SCHEMA_VERSION);
        let backups: Vec<_> = fs::read_dir(dir.path())
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().contains(".corrupt-"))
            .collect();
        assert_eq!(backups.len(), 1);

        // Non-corruption error (directory passed as db path) must fail without deleting directory
        let dir_as_db = dir.path().join("not-a-file");
        fs::create_dir_all(&dir_as_db).unwrap();
        assert!(AppDatabase::open(dir_as_db.clone(), None, None).is_err());
        assert!(dir_as_db.exists());
    }

    #[test]
    fn reset_settings_only_preserves_user_data_trash_language_and_applock() {
        let db = AppDatabase::open_in_memory().unwrap();
        let cat = db
            .create_category(CreateCategoryInput {
                id: None,
                name: "Product".to_string(),
                color: Some("#2563eb".to_string()),
                pinned: None,
            })
            .unwrap();
        let todo = db
            .create_todo(CreateTodoInput {
                id: None,
                title: "Keep this task".to_string(),
                notes: None,
                completed: None,
                important: None,
                pinned: None,
                priority: Some("high".to_string()),
                start_date: None,
                due_date: None,
                due_time: None,
                tags: None,
                category_id: Some(cat.id.clone()),
                subtasks: None,
            })
            .unwrap();
        db.create_subtask(&todo.id, "Sub 1").unwrap();
        db.update_settings(&json!({
            "language": "de",
            "themeMode": "dark",
            "themeId": "gradient",
            "priorityColors": { "high": "#7c3aed", "normal": "#16a34a", "low": "#d97706" }
        }))
        .unwrap();
        db.write_raw_settings_tx(&[("appLockEnabled", Some("1")), ("appLockType", Some("pin4"))])
            .unwrap();

        let fresh = db.reset_settings_only().unwrap();
        assert_eq!(fresh.categories.len(), 1);
        assert_eq!(fresh.todos.len(), 1);
        assert_eq!(fresh.todos[0].subtasks.len(), 1);
        assert_eq!(fresh.settings.theme_mode, "system");
        assert_eq!(fresh.settings.theme_id, "gradient");
        assert_eq!(fresh.settings.window_backdrop.as_deref(), Some("acrylic"));
        assert_eq!(fresh.settings.priority_colors, None);
        assert_eq!(fresh.settings.language, "de");
        assert_eq!(fresh.settings.onboarding_completed, Some(true));
        assert_eq!(
            db.read_raw_setting("appLockEnabled").unwrap().as_deref(),
            Some("1")
        );

        // Verify orthogonal windowBackdrop + custom color persistence AND legacy migration
        db.update_settings(&json!({ "windowBackdrop": "acrylic", "themeId": "palette-purple" }))
            .unwrap();
        let after_acrylic = db.get_settings().unwrap();
        assert_eq!(after_acrylic.theme_id, "palette-purple");
        assert_eq!(after_acrylic.window_backdrop.as_deref(), Some("acrylic"));

        db.update_settings(&json!({ "windowBackdrop": "mica", "themeId": "palette-green" }))
            .unwrap();
        let after_mica = db.get_settings().unwrap();
        assert_eq!(after_mica.theme_id, "palette-green");
        assert_eq!(after_mica.window_backdrop.as_deref(), Some("mica"));

        // Legacy themeId migration (backdrop-mica -> palette-black + windowBackdrop=mica)
        db.update_settings(&json!({ "windowBackdrop": "none", "themeId": "palette-red" }))
            .unwrap();
        db.update_settings(&json!({ "themeId": "backdrop-mica" }))
            .unwrap();
        let migrated = db.get_settings().unwrap();
        assert_eq!(migrated.theme_id, "palette-black");
        assert_eq!(migrated.window_backdrop.as_deref(), Some("mica"));

        // Button text color persistence, HEX normalization, and validation
        db.update_settings(&json!({
            "buttonTextColorMode": "custom",
            "customButtonTextColor": "#0F8"
        }))
        .unwrap();
        let after_btn = db.get_settings().unwrap();
        assert_eq!(after_btn.button_text_color_mode.as_deref(), Some("custom"));
        assert_eq!(
            after_btn.custom_button_text_color.as_deref(),
            Some("#00ff88")
        );

        // Invalid buttonTextColorMode / HEX are safely ignored
        db.update_settings(&json!({
            "buttonTextColorMode": "neon",
            "customButtonTextColor": "invalid"
        }))
        .unwrap();
        let after_invalid = db.get_settings().unwrap();
        assert_eq!(
            after_invalid.button_text_color_mode.as_deref(),
            Some("custom")
        );
        assert_eq!(
            after_invalid.custom_button_text_color.as_deref(),
            Some("#00ff88")
        );

        db.update_settings(&json!({ "buttonTextColorMode": "white" }))
            .unwrap();
        assert_eq!(
            db.get_settings().unwrap().button_text_color_mode.as_deref(),
            Some("white")
        );
    }

    #[test]
    fn todo_subtask_crud_and_scoped_trash_restore() {
        let db = AppDatabase::open_in_memory().unwrap();
        let cat = db
            .create_category(CreateCategoryInput {
                id: None,
                name: "Inbox".to_string(),
                color: Some("#2563eb".to_string()),
                pinned: Some(false),
            })
            .unwrap();
        let todo = db
            .create_todo(CreateTodoInput {
                id: None,
                title: "Initial Task".to_string(),
                notes: Some("Notes".to_string()),
                completed: Some(false),
                important: Some(false),
                pinned: Some(false),
                priority: Some("normal".to_string()),
                start_date: None,
                due_date: Some("2026-12-20".to_string()),
                due_time: Some("09:30".to_string()),
                tags: Some(vec!["rust".to_string()]),
                category_id: Some(cat.id.clone()),
                subtasks: Some(vec![crate::models::SubtaskSeedInput {
                    title: "Sub A".to_string(),
                    completed: Some(false),
                }]),
            })
            .unwrap();
        assert_eq!(todo.subtasks.len(), 1);

        let updated = db
            .update_todo(
                &todo.id,
                UpdateTodoInput {
                    title: Some("Renamed Task".to_string()),
                    completed: Some(true),
                    priority: Some("high".to_string()),
                    category_id: Some(None),
                    ..Default::default()
                },
            )
            .unwrap()
            .unwrap();
        assert_eq!(updated.title, "Renamed Task");
        assert!(updated.completed);
        assert_eq!(updated.priority, "high");
        assert_eq!(updated.category_id, None);

        let sub = db.create_subtask(&todo.id, "Sub B").unwrap().unwrap();
        let sub_up = db
            .update_subtask(
                &sub.id,
                UpdateSubtaskInput {
                    title: Some("Sub B Edited".to_string()),
                    completed: Some(true),
                },
            )
            .unwrap()
            .unwrap();
        assert_eq!(sub_up.title, "Sub B Edited");
        assert!(sub_up.completed);
        assert!(db.delete_subtask(&sub.id).unwrap());

        // Soft-delete both todo and category, then restore ONLY todos first
        db.soft_delete_todo(&todo.id).unwrap();
        db.soft_delete_category(&cat.id).unwrap();

        let (restored_todos, restored_cats, snap) = db.restore_all_trash("todos").unwrap();
        assert_eq!(restored_todos, 1);
        assert_eq!(restored_cats, 0);
        assert_eq!(snap.todos.len(), 1);
        assert_eq!(snap.trashed_todos.len(), 0);
        assert_eq!(snap.trashed_categories.len(), 1);

        // Now restore ONLY categories
        let (restored_todos_2, restored_cats_2, snap_2) =
            db.restore_all_trash("categories").unwrap();
        assert_eq!(restored_todos_2, 0);
        assert_eq!(restored_cats_2, 1);
        assert_eq!(snap_2.categories.len(), 1);
        assert_eq!(snap_2.trashed_categories.len(), 0);
    }

    #[test]
    fn trash_auto_purge_removes_only_expired_items() {
        let db = AppDatabase::open_in_memory().unwrap();
        let old_todo = db
            .create_todo(CreateTodoInput {
                id: None,
                title: "Expired".to_string(),
                notes: None,
                completed: None,
                important: None,
                pinned: None,
                priority: None,
                start_date: None,
                due_date: None,
                due_time: None,
                tags: None,
                category_id: None,
                subtasks: None,
            })
            .unwrap();
        let recent_todo = db
            .create_todo(CreateTodoInput {
                id: None,
                title: "Recent".to_string(),
                notes: None,
                completed: None,
                important: None,
                pinned: None,
                priority: None,
                start_date: None,
                due_date: None,
                due_time: None,
                tags: None,
                category_id: None,
                subtasks: None,
            })
            .unwrap();

        db.soft_delete_todo(&old_todo.id).unwrap();
        db.soft_delete_todo(&recent_todo.id).unwrap();
        // Backdate old_todo to 2020
        {
            let conn = db.lock_conn().unwrap();
            conn.execute(
                "UPDATE todos SET deleted_at = '2020-01-01T00:00:00.000Z' WHERE id = ?1",
                params![old_todo.id],
            )
            .unwrap();
        }

        let (purged_todos, purged_cats) = db.purge_expired_trash(30).unwrap();
        assert_eq!(purged_todos, 1);
        assert_eq!(purged_cats, 0);
        let snap = db.get_bootstrap().unwrap();
        assert_eq!(snap.trashed_todos.len(), 1);
        assert_eq!(snap.trashed_todos[0].id, recent_todo.id);
    }

    #[test]
    fn export_and_atomic_import_backup_preserves_state_and_rejects_invalid() {
        let db = AppDatabase::open_in_memory().unwrap();
        db.create_todo(CreateTodoInput {
            id: None,
            title: "Original Exported".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: Some("high".to_string()),
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();

        let (json_text, file_name) = db.export_backup().unwrap();
        assert!(file_name.starts_with("vellium-tasks-backup-"));
        assert!(file_name.ends_with(".json"));
        let parsed: Value = serde_json::from_str(&json_text).unwrap();

        // Invalid payload must fail without wiping data
        assert!(db.import_backup(&json!({ "invalid": true })).is_err());
        assert_eq!(db.get_bootstrap().unwrap().todos.len(), 1);

        // Reset all data and import backup back
        db.reset_all_data(false).unwrap();
        assert_eq!(db.get_bootstrap().unwrap().todos.len(), 0);
        let restored = db.import_backup(&parsed).unwrap();
        assert_eq!(restored.todos.len(), 1);
        assert_eq!(restored.todos[0].title, "Original Exported");
    }

    #[test]
    fn setup_language_parity_honors_initial_and_installer_override() {
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("agendamea.db");

        {
            let db1 = AppDatabase::open(db_path.clone(), Some("de-DE"), None).unwrap();
            assert_eq!(db1.get_settings().unwrap().language, "de");
        }
        {
            // Subsequent normal launch preserves user's saved language even if OS locale differs
            let db2 = AppDatabase::open(db_path.clone(), Some("fr-FR"), None).unwrap();
            assert_eq!(db2.get_settings().unwrap().language, "de");
        }
        {
            // Explicit Setup re-run with installer-language override updates language immediately
            let db3 = AppDatabase::open(db_path.clone(), Some("en-US"), Some("ja")).unwrap();
            assert_eq!(db3.get_settings().unwrap().language, "ja");
        }
    }

    #[test]
    fn verifies_wal_synchronous_foreign_keys_and_busy_timeout_pragmas() {
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("pragmas.db");
        let db = AppDatabase::open(db_path, Some("tr"), None).unwrap();
        let conn = db.lock_conn().unwrap();
        let journal_mode: String = conn
            .query_row("PRAGMA journal_mode", [], |r| r.get(0))
            .unwrap();
        let synchronous: i64 = conn
            .query_row("PRAGMA synchronous", [], |r| r.get(0))
            .unwrap();
        let foreign_keys: i64 = conn
            .query_row("PRAGMA foreign_keys", [], |r| r.get(0))
            .unwrap();
        let busy_timeout: i64 = conn
            .query_row("PRAGMA busy_timeout", [], |r| r.get(0))
            .unwrap();
        assert_eq!(journal_mode.to_ascii_lowercase(), "wal");
        assert_eq!(synchronous, 1); // NORMAL
        assert_eq!(foreign_keys, 1); // ON
        assert_eq!(busy_timeout, 5000);
        drop(conn);

        // Create a task so WAL receives frames, then verify clean shutdown truncates WAL to 0 bytes
        db.create_todo(CreateTodoInput {
            id: None,
            title: "Shutdown Checkpoint Task".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: None,
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();
        db.optimize_and_checkpoint_on_shutdown();
        let wal_path = dir.path().join("pragmas.db-wal");
        let wal_len = fs::metadata(&wal_path).map(|m| m.len()).unwrap_or(0);
        assert_eq!(wal_len, 0);
        assert_eq!(db.get_bootstrap().unwrap().todos.len(), 1);
    }

    #[test]
    fn concurrency_stress_test_16_threads_no_busy_or_deadlock() {
        use std::sync::Arc;
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("concurrent.db");
        let db = Arc::new(AppDatabase::open(db_path, Some("en"), None).unwrap());

        let rt = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(8)
            .enable_all()
            .build()
            .unwrap();

        rt.block_on(async {
            let mut handles = Vec::new();
            for worker_idx in 0..16usize {
                let db_clone = Arc::clone(&db);
                handles.push(tokio::task::spawn_blocking(move || {
                    for iter in 0..10usize {
                        let todo = db_clone
                            .create_todo(CreateTodoInput {
                                id: None,
                                title: format!("Worker {worker_idx} Task {iter}"),
                                notes: Some("Concurrent stress".to_string()),
                                completed: Some(false),
                                important: Some(iter % 2 == 0),
                                pinned: Some(false),
                                priority: Some("normal".to_string()),
                                start_date: None,
                                due_date: Some("2026-12-20".to_string()),
                                due_time: None,
                                tags: Some(vec![format!("w{worker_idx}")]),
                                category_id: None,
                                subtasks: None,
                            })
                            .expect("concurrent create_todo must not hit SQLITE_BUSY");
                        let _ = db_clone
                            .create_subtask(&todo.id, "Concurrent sub")
                            .expect("concurrent create_subtask must succeed");
                        let _ = db_clone
                            .update_todo(
                                &todo.id,
                                UpdateTodoInput {
                                    completed: Some(iter % 3 == 0),
                                    ..Default::default()
                                },
                            )
                            .expect("concurrent update_todo must succeed");
                        let _ = db_clone
                            .get_bootstrap()
                            .expect("concurrent read must succeed");
                    }
                }));
            }
            for h in handles {
                h.await.expect("worker task must not panic or deadlock");
            }
        });

        let snap = db.get_bootstrap().unwrap();
        assert_eq!(snap.todos.len(), 160);
        assert!(snap.todos.iter().all(|t| t.subtasks.len() == 1));
    }

    #[test]
    fn turkish_diacritics_and_legacy_v5_read_write_roundtrip() {
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("turkish.db");
        let db = AppDatabase::open(db_path, Some("tr"), None).unwrap();

        let titles = [
            "İstanbul sunumunu hazırla",
            "ıspanak yemeği tarifi",
            "Şehir içi ulaşım kartı",
            "Ğ harfi testi ve öğrenme",
            "Üniversite kaydı tamamla",
            "Ödeme planını güncelle",
            "Çalışma masasını düzenle",
        ];
        for title in titles {
            db.create_todo(CreateTodoInput {
                id: None,
                title: title.to_string(),
                notes: Some(format!("Not: {title}")),
                completed: None,
                important: None,
                pinned: None,
                priority: None,
                start_date: None,
                due_date: None,
                due_time: None,
                tags: Some(vec!["türkçe".to_string()]),
                category_id: None,
                subtasks: None,
            })
            .unwrap();
        }

        let snap = db.get_bootstrap().unwrap();
        assert_eq!(snap.todos.len(), titles.len());
        for expected in titles {
            assert!(snap.todos.iter().any(|t| t.title == expected));
        }

        // Verify FTS5 index matches Turkish diacritic tokens
        let conn = db.lock_conn().unwrap();
        let matched: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM todos_fts WHERE todos_fts MATCH 'İstanbul'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(matched, 1);
        let matched_c: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM todos_fts WHERE todos_fts MATCH 'Çalışma'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(matched_c, 1);
    }

    #[test]
    fn import_backup_rejects_payloads_over_5mb_without_modifying_existing_data() {
        let db = AppDatabase::open_in_memory().unwrap();
        db.create_todo(CreateTodoInput {
            id: None,
            title: "Must Survive Oversized Import".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: None,
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();

        let giant_notes = "A".repeat(5 * 1024 * 1024 + 1024);
        let oversized = json!({
            "categories": [],
            "todos": [{ "title": "Huge", "notes": giant_notes }]
        });

        let err = db.import_backup(&oversized).unwrap_err();
        let serialized = serde_json::to_value(&err).unwrap();
        assert_eq!(serialized["code"], "VALIDATION_ERROR");
        assert!(
            serialized["message"]
                .as_str()
                .unwrap_or("")
                .contains("5 MB")
        );

        let snap = db.get_bootstrap().unwrap();
        assert_eq!(snap.todos.len(), 1);
        assert_eq!(snap.todos[0].title, "Must Survive Oversized Import");
    }

    #[test]
    fn accessibility_defaults_roundtrip_explicitly_after_toggling_off() {
        let db = AppDatabase::open_in_memory().unwrap();
        db.update_settings(&json!({
            "zoomPercent": 125,
            "highContrast": true,
            "reducedMotion": true,
            "strongFocusRing": true
        }))
        .unwrap();

        let enabled = db.get_settings().unwrap();
        assert_eq!(enabled.zoom_percent, Some(125));
        assert_eq!(enabled.high_contrast, Some(true));
        assert_eq!(enabled.reduced_motion, Some(true));
        assert_eq!(enabled.strong_focus_ring, Some(true));

        db.update_settings(&json!({
            "zoomPercent": 100,
            "highContrast": false,
            "reducedMotion": false,
            "strongFocusRing": false
        }))
        .unwrap();

        let reset = db.get_settings().unwrap();
        assert_eq!(reset.zoom_percent, Some(100));
        assert_eq!(reset.high_contrast, Some(false));
        assert_eq!(reset.reduced_motion, Some(false));
        assert_eq!(reset.strong_focus_ring, Some(false));
    }

    #[test]
    fn import_backup_resets_omitted_appearance_settings_while_preserving_device_keys() {
        let db = AppDatabase::open_in_memory().unwrap();
        db.update_settings(&json!({
            "themeMode": "dark",
            "themeId": "palette-red",
            "windowBackdrop": "mica",
            "buttonTextColorMode": "white",
            "highContrast": true,
            "zoomPercent": 125,
            "onedriveCustomPath": "C:\\Backups\\Agendamea"
        }))
        .unwrap();
        db.write_raw_settings_tx(&[("appLockEnabled", Some("true"))])
            .unwrap();

        // Older backup omits buttonTextColorMode, highContrast, zoomPercent, windowBackdrop
        let older_backup = json!({
            "categories": [],
            "todos": [],
            "settings": {
                "themeMode": "light",
                "themeId": "palette-blue"
            }
        });
        db.import_backup(&older_backup).unwrap();

        let after = db.get_settings().unwrap();
        assert_eq!(after.theme_mode, "light");
        assert_eq!(after.theme_id, "palette-blue");
        assert_eq!(after.window_backdrop, None);
        assert_eq!(after.button_text_color_mode, None);
        assert_eq!(after.high_contrast, None);
        assert_eq!(after.zoom_percent, None);
        assert_eq!(
            after.onedrive_custom_path.as_deref(),
            Some("C:\\Backups\\Agendamea")
        );
        let raw_lock = db.read_raw_setting("appLockEnabled").unwrap();
        assert_eq!(raw_lock.as_deref(), Some("true"));
    }
}
