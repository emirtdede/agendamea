import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { registerRequestLogger } from '../../server/middleware/requestLogger.ts';
import { validateBody } from '../../server/middleware/validate.ts';
import crashDiagnostics from '../../shared/crashDiagnostics.cjs';
import loggerMod from '../../shared/logger.cjs';
import schemas from '../../shared/schemas/index.cjs';
import { createWorkspaceUiStore } from '../../src/store/workspaceUiStore';

test('ENTERPRISE-1: Pino logger emits redacted NDJSON and rotates files safely on Windows', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agendamea-logger-test-'));
  try {
    const { logger, logFilePath, flushSync, close } = loggerMod.createAppLogger({
      dataDir: tmpDir,
      processName: 'server',
      level: 'info',
    });

    logger.info?.(
      {
        secret: 'whsec_superSecretValue12345',
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.secret',
        note: 'Failed reading C:\\Users\\emir\\Documents\\secret.json with whsec_inlineSecret99',
      },
      'Sync failed for C:\\Users\\emir\\AppData\\Agendamea with Bearer tok_999999',
    );
    flushSync();
    close();

    const raw = fs.readFileSync(logFilePath, 'utf8').trim();
    assert.ok(raw.length > 0, 'Logger must write NDJSON line to server.log');
    const parsed = JSON.parse(raw.split(/\r?\n/)[0] ?? '{}') as Record<string, unknown>;
    assert.equal(parsed.secret, '[REDACTED]');
    assert.equal(parsed.authorization, '[REDACTED]');
    assert.ok(!raw.includes('whsec_superSecretValue12345'), 'Must redact whsec_ token');
    assert.ok(!raw.includes('eyJhbGciOiJIUzI1NiJ9'), 'Must redact Bearer token');
    assert.ok(!raw.includes('C:\\Users\\emir'), 'Must redact Windows user profile path');

    const sanitized = loggerMod.sanitizeTextForLog(
      'Path /Users/alice/private whsec_abc123456789 Bearer tok_secret_xyz',
    );
    assert.ok(!sanitized.includes('/Users/alice'));
    assert.ok(!sanitized.includes('whsec_abc123456789'));
    assert.ok(!sanitized.includes('tok_secret_xyz'));

    // Rotation test: pre-seed >5 MB log file and verify rotation rotates to server.1.log
    fs.writeFileSync(logFilePath, Buffer.alloc(5 * 1024 * 1024 + 128, 65));
    const rotated = loggerMod.createAppLogger({
      dataDir: tmpDir,
      processName: 'server',
      level: 'info',
    });
    rotated.logger.info?.('post-rotation-entry');
    rotated.flushSync();
    rotated.close();
    const expectedRotatedPath = path.join(path.dirname(logFilePath), 'server.1.log');
    assert.ok(
      fs.existsSync(expectedRotatedPath),
      'Rotation must move oversized log to server.1.log',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 50 });
  }
});

test('ENTERPRISE-2: Local crashDiagnostics writes redacted JSON reports and enforces 10-file cap', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agendamea-crash-test-'));
  try {
    let lastFilePath = '';
    for (let i = 0; i < 12; i += 1) {
      const err = new Error(
        `Crash #${i} at C:\\Users\\emir\\secret.db token Bearer secret_tok_${i} whsec_key_${i}`,
      );
      const written = crashDiagnostics.writeCrashReport({
        dataDir: tmpDir,
        source: 'unit-test',
        error: err,
        context: { apiSecret: `whsec_ctx_${i}`, step: i },
      });
      if (written.filePath) lastFilePath = written.filePath;
    }

    const reports = crashDiagnostics.listCrashReports(tmpDir);
    assert.ok(
      reports.length <= 10,
      `Crash retention cap must keep <=10 files (got ${reports.length})`,
    );
    assert.ok(reports.length >= 1, 'At least one crash report must exist');

    const raw = fs.readFileSync(lastFilePath, 'utf8');
    assert.ok(!raw.includes('C:\\Users\\emir'), 'Crash report must redact Windows user path');
    assert.ok(!raw.includes('secret_tok_'), 'Crash report must redact Bearer token');
    assert.ok(!raw.includes('whsec_key_'), 'Crash report must redact whsec_ secret');
    assert.ok(!raw.includes('whsec_ctx_'), 'Crash report must redact context secret');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 50 });
  }
});

test('ENTERPRISE-3: Shared Zod v4 schemas validate todo and crash report payloads cleanly', () => {
  const okTodo = schemas.CreateTodoBodySchema.safeParse({
    title: 'Ship enterprise release',
    priority: 'high',
    dueDate: '2026-12-01',
    dueTime: '09:30',
    tags: ['release'],
  });
  assert.equal(okTodo.success, true);

  const badTodo = schemas.CreateTodoBodySchema.safeParse({ title: '   ' });
  assert.equal(badTodo.success, false);

  const badPatch = schemas.UpdateTodoBodySchema.safeParse({ completed: 'not-a-boolean' });
  assert.equal(badPatch.success, false);
  const badTitlePatch = schemas.UpdateTodoBodySchema.safeParse({ title: 12345 });
  assert.equal(badTitlePatch.success, false);

  const okCrash = schemas.CrashReportBodySchema.safeParse({
    source: 'renderer',
    message: 'Render failure',
  });
  assert.equal(okCrash.success, true);
});

test('ENTERPRISE-4: workspaceUiStore isolates instances, handles Back/Forward history, Settings popup, and GitHub/Sponsor modals', () => {
  const storeA = createWorkspaceUiStore();
  const storeB = createWorkspaceUiStore();
  let notifications = 0;
  const unsub = storeA.subscribe(() => {
    notifications += 1;
  });

  storeA.openSettings('notifications');
  assert.equal(storeA.getState().isSettingsOpen, true);
  assert.equal(storeA.getState().settingsInitialTab, 'notifications');
  assert.equal(storeB.getState().isSettingsOpen, false, 'Store instances must remain isolated');

  storeA.closeSettings();
  assert.equal(storeA.getState().isSettingsOpen, false);

  const prevCount = notifications;
  storeA.setLayoutMode('list');
  assert.equal(notifications, prevCount, 'Unchanged field patch must bail out without notifying');

  // Navigation history (Back / Forward)
  assert.equal(storeA.getState().navIndex, 0);
  storeA.selectView({ type: 'smart', id: 'today' });
  assert.deepEqual(storeA.getState().activeView, { type: 'smart', id: 'today' });
  assert.equal(storeA.getState().navIndex, 1);

  assert.equal(storeA.goBack(), true);
  assert.deepEqual(storeA.getState().activeView, { type: 'smart', id: 'all' });
  assert.equal(storeA.getState().navIndex, 0);

  assert.equal(storeA.goForward(), true);
  assert.deepEqual(storeA.getState().activeView, { type: 'smart', id: 'today' });

  // External Link popup (GitHub & Sponsor)
  storeA.setExternalLinkModal('github');
  assert.equal(storeA.getState().externalLinkModal, 'github');
  storeA.setExternalLinkModal('sponsor');
  assert.equal(storeA.getState().externalLinkModal, 'sponsor');
  storeA.setExternalLinkModal(null);
  assert.equal(storeA.getState().externalLinkModal, null);

  storeA.setSearchQuery('audit');
  storeA.setTagFilter('qa');
  storeA.resetNavigationForRestore();
  assert.equal(storeA.getState().searchQuery, '');
  assert.equal(storeA.getState().tagFilter, null);
  assert.deepEqual(storeA.getState().activeView, { type: 'smart', id: 'all' });

  unsub();
  assert.equal(storeA.getListenerCount(), 0);
});

test('ENTERPRISE-5: Express validateBody and requestLogger enforce validation and attach X-Request-Id', async () => {
  const app = express();
  app.use(express.json());
  registerRequestLogger(app);
  app.post(
    '/api/test-validate',
    validateBody(schemas.CreateTodoBodySchema, 'Invalid todo'),
    (req, res) => {
      res.status(201).json({ accepted: req.body });
    },
  );
  app.get('/api/test-error', (_req, res) => {
    res.status(500).json({ error: 'boom' });
  });
  app.get('/non-api', (_req, res) => {
    res.status(200).send('ok');
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    const badRes = await fetch(`http://127.0.0.1:${port}/api/test-validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-custom-42' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(badRes.status, 400);
    assert.equal(badRes.headers.get('x-request-id'), 'req-custom-42');

    const okRes = await fetch(`http://127.0.0.1:${port}/api/test-validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Ship v2', priority: 'high' }),
    });
    assert.equal(okRes.status, 201);
    assert.ok(okRes.headers.get('x-request-id'), 'Middleware must auto-generate X-Request-Id');

    const errRes = await fetch(`http://127.0.0.1:${port}/api/test-error`);
    assert.equal(errRes.status, 500);

    const nonApiRes = await fetch(`http://127.0.0.1:${port}/non-api`);
    assert.equal(nonApiRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
