'use strict';

/**
 * Shared SQLite Schema (v6 + FTS5) Core for Agendamea.
 * Single source of truth consumed by `src/db/database.ts`.
 */

const SCHEMA_VERSION = 6;

/** @type {WeakMap<object, Map<string, any>>} */
const STMT_CACHE = new WeakMap();

/**
 * Returns a cached better-sqlite3 prepared Statement per database handle.
 * Eliminates repeated SQL bytecode compilation across hot DAO/repository paths.
 */
function prepareCached(db, sql) {
  let map = STMT_CACHE.get(db);
  if (!map) {
    map = new Map();
    STMT_CACHE.set(db, map);
  }
  let stmt = map.get(sql);
  if (!stmt) {
    stmt = db.prepare(sql);
    map.set(sql, stmt);
  }
  return stmt;
}

function applyAgendameaSchema(db, options = {}) {
  const selfHealFts = options.selfHealFts !== false;
  const currentVersion = Number(db.pragma('user_version', { simple: true }) ?? 0);

  if (currentVersion >= SCHEMA_VERSION) {
    if (selfHealFts) {
      try {
        const todoCount = Number(
          prepareCached(db, 'SELECT COUNT(*) as c FROM todos').get()?.c || 0,
        );
        const ftsCount = Number(
          prepareCached(db, 'SELECT COUNT(*) as c FROM todos_fts').get()?.c || 0,
        );
        if (todoCount !== ftsCount) {
          db.exec("INSERT INTO todos_fts(todos_fts) VALUES('rebuild')");
        }
      } catch {
        try {
          db.exec("INSERT INTO todos_fts(todos_fts) VALUES('rebuild')");
        } catch {
          // Ignore rebuild failure on restricted handles
        }
      }
    }
    return;
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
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
    CREATE INDEX IF NOT EXISTS idx_subtasks_todo ON subtasks(todo_id);
  `);

  if (currentVersion < SCHEMA_VERSION) {
    const catCols = db.pragma('table_info(categories)');
    if (!catCols.some((c) => c.name === 'deleted_at')) {
      db.exec('ALTER TABLE categories ADD COLUMN deleted_at TEXT DEFAULT NULL');
    }
    if (!catCols.some((c) => c.name === 'pinned')) {
      db.exec('ALTER TABLE categories ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
    }

    const todoCols = db.pragma('table_info(todos)');
    if (!todoCols.some((c) => c.name === 'deleted_at')) {
      db.exec('ALTER TABLE todos ADD COLUMN deleted_at TEXT DEFAULT NULL');
    }
    if (!todoCols.some((c) => c.name === 'pinned')) {
      db.exec('ALTER TABLE todos ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_categories_deleted ON categories(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_todos_deleted ON todos(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_todos_active_order
        ON todos(pinned DESC, sort_order ASC, created_at DESC)
        WHERE deleted_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_todos_active_schedule
        ON todos(deleted_at, completed, due_date);
      CREATE INDEX IF NOT EXISTS idx_categories_active_order
        ON categories(pinned DESC, sort_order ASC, created_at ASC)
        WHERE deleted_at IS NULL;
    `);
  }

  const latestTodoCols = db.pragma('table_info(todos)');
  if (!latestTodoCols.some((c) => c.name === 'start_date')) {
    db.exec('ALTER TABLE todos ADD COLUMN start_date TEXT DEFAULT NULL');
  }
  if (!latestTodoCols.some((c) => c.name === 'due_time')) {
    db.exec('ALTER TABLE todos ADD COLUMN due_time TEXT DEFAULT NULL');
  }
  if (!latestTodoCols.some((c) => c.name === 'tags')) {
    db.exec("ALTER TABLE todos ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'");
  }

  db.exec(`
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
  `);

  if (currentVersion < SCHEMA_VERSION) {
    db.exec(`
      DROP TRIGGER IF EXISTS todos_fts_au;
      CREATE TRIGGER todos_fts_au AFTER UPDATE OF title, notes, tags ON todos BEGIN
        INSERT INTO todos_fts(todos_fts, rowid, title, notes, tags)
        VALUES ('delete', old.rowid, old.title, old.notes, old.tags);
        INSERT INTO todos_fts(rowid, title, notes, tags)
        VALUES (new.rowid, new.title, new.notes, new.tags);
      END;
    `);
  } else {
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS todos_fts_au AFTER UPDATE OF title, notes, tags ON todos BEGIN
        INSERT INTO todos_fts(todos_fts, rowid, title, notes, tags)
        VALUES ('delete', old.rowid, old.title, old.notes, old.tags);
        INSERT INTO todos_fts(rowid, title, notes, tags)
        VALUES (new.rowid, new.title, new.notes, new.tags);
      END;
    `);
  }

  const rebuildFts = () => {
    try {
      db.exec("INSERT INTO todos_fts(todos_fts) VALUES('rebuild')");
    } catch {
      // Ignore rebuild failure on restricted handles
    }
  };

  if (currentVersion < SCHEMA_VERSION) {
    rebuildFts();
    db.pragma(`user_version = ${SCHEMA_VERSION}`);
  } else if (selfHealFts) {
    try {
      const todoCount = Number(db.prepare('SELECT COUNT(*) as c FROM todos').get()?.c || 0);
      const ftsCount = Number(db.prepare('SELECT COUNT(*) as c FROM todos_fts').get()?.c || 0);
      if (todoCount !== ftsCount) {
        rebuildFts();
      }
    } catch {
      rebuildFts();
    }
  }
}

function seedDefaultSettings(db, initialLocale = 'tr') {
  const safeLocale =
    typeof initialLocale === 'string' && initialLocale.trim() ? initialLocale.trim() : 'tr';
  const stmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  const defaults = [
    ['themeMode', 'system'],
    ['themeId', 'palette-black'],
    ['sidebarCollapsed', '0'],
    ['themeCustomized', '0'],
    ['language', safeLocale],
    ['autoUpdateCheck', '1'],
    ['onedriveAutoSync', '0'],
    ['onedriveCustomPath', ''],
    ['onboardingCompleted', '0'],
  ];
  const tx = db.transaction(() => {
    for (const [k, v] of defaults) {
      stmt.run(k, v);
    }
  });
  tx();
}

module.exports = {
  SCHEMA_VERSION,
  prepareCached,
  applyAgendameaSchema,
  seedDefaultSettings,
};
