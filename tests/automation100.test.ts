import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { TodoDatabase } from '../src/db/database';

const require = createRequire(import.meta.url);
const textNormalize = require('../shared/textNormalize.cjs');

test('T-0.3: Dual-layer locale-safe search normalizer fixes API/IT Turkish dotless-I collisions', () => {
  assert.equal(textNormalize.matchesNormalized('API Entegrasyonu', 'api'), true);
  assert.equal(textNormalize.matchesNormalized('api entegrasyonu', 'API'), true);
  assert.equal(textNormalize.matchesNormalized('IT Destek', 'it'), true);
  assert.equal(textNormalize.matchesNormalized('it destek', 'IT'), true);
  assert.equal(textNormalize.matchesNormalized('İstanbul Raporu', 'istanbul'), true);
  assert.equal(textNormalize.matchesNormalized('İstanbul Raporu', 'ISTANBUL'), true);
  assert.equal(textNormalize.matchesNormalized('Işık Sensörü', 'isik'), true);
  assert.equal(textNormalize.equalsNormalized('IT', 'it'), true);
  assert.equal(textNormalize.equalsNormalized('API', 'api'), true);

  const db = new TodoDatabase(':memory:');
  try {
    db.createTodo({ title: 'API Entegrasyonu' });
    db.createTodo({ title: 'IT Destek' });
    db.createTodo({ title: 'İstanbul Raporu' });
    assert.ok(db.findTodoBySelector('api'));
    assert.ok(db.findTodoBySelector('it'));
    assert.ok(db.findTodoBySelector('istanbul'));
  } finally {
    db.close();
  }
});

test('Schema v6 tables & FTS5 search index stay synchronized cleanly', () => {
  const db = new TodoDatabase(':memory:');
  try {
    const version = Number(db.getRawDb().pragma('user_version', { simple: true }));
    assert.equal(version, 6);
    db.createTodo({ title: 'FTS sync verification task', notes: 'SQLite WAL' });
    const ftsCount = Number(
      (db.getRawDb().prepare('SELECT COUNT(*) as c FROM todos_fts').get() as { c: number }).c,
    );
    assert.equal(ftsCount, 1);
  } finally {
    db.close();
  }
});
