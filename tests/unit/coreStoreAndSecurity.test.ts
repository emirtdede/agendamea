import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  assertSafeLocalSyncFolder,
  isLoopbackAddress,
  isLoopbackHostname,
  isPlainObject,
  parseHostHeaderHostname,
  registerSecurityMiddleware,
  sendRouteError,
  timingSafeCompareStrings,
} from '../../server/middleware/security.ts';
import releaseUtils from '../../shared/releaseUtils.cjs';
import { TodoDatabase, ValidationError } from '../../src/db/database.ts';

test('CORE-1: releaseUtils compares semver and normalizes GitHub release payloads', () => {
  assert.equal(releaseUtils.compareSemver('1.2.0', '1.1.9'), 1);
  assert.equal(releaseUtils.compareSemver('1.1.0', '1.2.0'), -1);
  assert.equal(releaseUtils.compareSemver('v1.1.0', '1.1.0'), 0);
  assert.equal(releaseUtils.compareSemver('1.2.0', '1.2.0-beta.1'), 1);
  assert.equal(releaseUtils.compareSemver('1.2.0-beta.1', '1.2.0'), -1);
  assert.ok(releaseUtils.compareSemver('1.2.0-beta.2', '1.2.0-beta.1') > 0);

  const parsed = releaseUtils.parseGitHubRelease(
    {
      tag_name: 'v1.3.0',
      name: 'Agendamea v1.3.0',
      body: 'Release notes body',
      published_at: '2026-11-20T12:00:00Z',
      html_url: 'https://github.com/emirtdede/agendamea/releases/tag/v1.3.0',
      assets: [
        { name: 'Agendamea-Setup-1.3.0-win-x64.exe', browser_download_url: 'https://ex/setup.exe' },
        {
          name: 'Agendamea-Store-1.3.0-win-x64.msix',
          browser_download_url: 'https://ex/store.msix',
        },
      ],
    },
    '1.1.0',
    'https://github.com/emirtdede/agendamea/releases',
    '2026-11-24T00:00:00Z',
    { nativeLatestVersion: '1.4.0', nativeAutoUpdateReady: true, downloaded: false },
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.updateAvailable, true);
  assert.equal(parsed.latestVersion, '1.4.0');
  assert.equal(parsed.setupUrl, 'https://ex/setup.exe');
  assert.equal(parsed.msixUrl, 'https://ex/store.msix');
  assert.equal(parsed.nativeAutoUpdateReady, true);
  assert.equal(parsed.downloaded, false);
});

test('CORE-2: security middleware guards sync paths, loopback hosts, CORS, and error translation', async () => {
  const safeTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agendamea-sec-sync-'));
  try {
    assert.equal(assertSafeLocalSyncFolder(safeTmp), path.resolve(safeTmp));
    assert.throws(() => assertSafeLocalSyncFolder(''), ValidationError);
    assert.throws(() => assertSafeLocalSyncFolder('\\\\server\\share'), ValidationError);
    assert.throws(() => assertSafeLocalSyncFolder(path.parse(safeTmp).root), ValidationError);
    if (process.platform === 'win32') {
      assert.throws(
        () => assertSafeLocalSyncFolder(process.env.SystemRoot || 'C:\\Windows'),
        ValidationError,
      );
    }

    assert.equal(isPlainObject({ a: 1 }), true);
    assert.equal(isPlainObject([]), false);
    assert.equal(isPlainObject(null), false);
    assert.equal(isLoopbackAddress('127.0.0.1'), true);
    assert.equal(isLoopbackAddress('::ffff:127.0.0.1'), true);
    assert.equal(isLoopbackAddress('192.168.1.5'), false);
    assert.equal(isLoopbackAddress(undefined), false);
    assert.equal(isLoopbackHostname('localhost'), true);
    assert.equal(isLoopbackHostname('example.com'), false);
    assert.equal(timingSafeCompareStrings('secret123', 'secret123'), true);
    assert.equal(timingSafeCompareStrings('secret123', 'secret124'), false);
    assert.equal(timingSafeCompareStrings('', ''), false);
    assert.equal(parseHostHeaderHostname('127.0.0.1:3842'), '127.0.0.1');
    assert.equal(parseHostHeaderHostname(undefined), null);

    const db = new TodoDatabase(':memory:');
    const app = express();
    registerSecurityMiddleware({
      app,
      db,
      host: '127.0.0.1',
      triggerOneDriveAutoSync: () => {
        /* noop */
      },
      broadcastExternalChange: () => {
        /* noop */
      },
    });
    app.post('/api/val-err', (_req, res) => {
      sendRouteError(
        res,
        'val-err',
        new ValidationError('Geçersiz bulut eşitleme klasör yolu.'),
        'fallback',
      );
    });
    app.get('/api/server-err', (_req, res) => {
      sendRouteError(res, 'server-err', new Error('unexpected'), 'Fallback message');
    });
    app.get('/api/ok', (_req, res) => {
      res.json({ ok: true });
    });

    const srv = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = srv.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    try {
      const rOk = await fetch(`http://127.0.0.1:${port}/api/ok`, {
        headers: { Origin: `http://127.0.0.1:${port}` },
      });
      assert.equal(rOk.status, 200);

      const rVal = await fetch(`http://127.0.0.1:${port}/api/val-err`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Agendamea-Lang': 'en' },
        body: JSON.stringify({}),
      });
      assert.equal(rVal.status, 400);

      const rSrv = await fetch(`http://127.0.0.1:${port}/api/server-err`);
      assert.equal(rSrv.status, 500);
      const errJson = (await rSrv.json()) as { error: string };
      assert.equal(errJson.error, 'Fallback message');

      const rCorsBad = await fetch(`http://127.0.0.1:${port}/api/val-err`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example.com',
        },
        body: JSON.stringify({}),
      });
      assert.equal(rCorsBad.status, 403);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      db.close();
    }
  } finally {
    fs.rmSync(safeTmp, { recursive: true, force: true, maxRetries: 4, retryDelay: 50 });
  }
});
