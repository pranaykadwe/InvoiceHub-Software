import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

test('a preview without a database reports unavailable without trying to log in', async t => {
  process.env.DOTENV_CONFIG_PATH = 'no-local-preview-env';
  process.env.VERCEL = '1';
  process.env.VERCEL_ENV = 'preview';
  process.env.MIGRATION_PREVIEW = 'true';
  delete process.env.DATABASE_URL;
  const { default: app } = await import('../../api/server.js');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [path, method] of [['/api/health', 'GET'], ['/api/auth/login', 'POST']]) {
    const response = await fetch(base + path, { method });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'STAGING_DATABASE_PENDING');
  }
});
