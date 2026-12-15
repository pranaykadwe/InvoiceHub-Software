import { randomBytes } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { database, closePostgres } from '../src/config/postgres.js';
import { hostedErrors, showcase, viewerEmail } from '../src/config/hosting.js';
import { installShowcase } from '../src/scripts/showcase.js';
import { localPostgres } from './localPostgres.js';

test('isolated demo supports browsing and PDFs without access to business data', async t => {
  const stop = await localPostgres({ tls: true });
  let server;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await stop();
  });
  const url = new URL(process.env.DATABASE_URL);
  url.username = 'invoicehub_showcase';
  url.password = randomBytes(32).toString('hex');
  const owner = await database().connect();
  try {
    await owner.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role');
    const counts = await installShowcase(owner, url.password);
    assert.equal(counts.invoices, 116);
    await assert.rejects(installShowcase(owner, url.password), { code: '42P06' });
    assert.equal((await owner.query('SELECT count(*)::int n FROM invoicehub.invoices')).rows[0].n, 0);
  } finally { owner.release(); }
  await closePostgres();
  Object.assign(process.env, {
    DATABASE_URL: url.href, VERCEL_ENV: 'preview', VERCEL: '1', NODE_ENV: 'production',
    MIGRATION_PREVIEW: 'true', JWT_SECRET: randomBytes(40).toString('hex'),
    FRONTEND_URL: 'https://staging.example.test',
  });
  assert.equal(showcase(), true);
  for (const override of [{ VERCEL_ENV: 'production' }, { MIGRATION_PREVIEW: 'false' }]) {
    const env = { ...process.env, ...override };
    assert.equal(showcase(env), false);
    assert.ok(hostedErrors(env).length);
  }
  const reader = await database().connect();
  try {
    await reader.query('SET default_transaction_read_only = off');
    await assert.rejects(reader.query('SELECT 1 FROM invoicehub.users LIMIT 0'), { code: '42501' });
    await assert.rejects(reader.query('DELETE FROM invoicehub_showcase.invoices WHERE false'), { code: '42501' });
    await reader.query('SET default_transaction_read_only = on');
    const checks = await reader.query(`
      SELECT 1 FROM invoicehub_showcase.invoices i
      WHERE i."grandTotal" <> i."amountPaid" + i."balanceDue"
        OR i."amountPaid" <> (SELECT coalesce(sum(p.amount),0) FROM invoicehub_showcase.payments p WHERE p."invoiceId" = i._id)
      UNION ALL SELECT 1 FROM invoicehub_showcase.shops s
      WHERE s."currentBalance" <> (SELECT sum(i."balanceDue") FROM invoicehub_showcase.invoices i WHERE i."shopId" = s._id)
      UNION ALL SELECT 1 FROM invoicehub_showcase.products p
      WHERE p."stockQty" <> (SELECT sum(l."quantityChange") FROM invoicehub_showcase.stockledgers l WHERE l."productId" = p._id)`);
    assert.equal(checks.rowCount, 0);
  } finally { reader.release(); }

  const { default: app } = await import('../../api/server.js');
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const post = body => fetch(base + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await (await fetch(base + '/health')).json()).showcase, true);
  assert.equal((await post({ identifier: viewerEmail })).status, 403);
  const { user, token } = await (await post({ showcase: true })).json();
  assert.equal(user.email, viewerEmail);
  assert.equal(user.companies.length, 2);
  assert.equal(user.showcase, true);
  const headers = { Authorization: 'Bearer ' + token, 'x-company-id': user.companyId };
  const get = path => fetch(base + path, { headers });
  assert.equal((await get('/dashboard')).status, 200);
  assert.equal((await (await get('/billing')).json()).plan.name, 'Growth');
  const { invoices } = await (await get('/invoices')).json();
  assert.equal(invoices.length, 84);
  const pdf = await get('/invoices/' + invoices[0]._id + '/pdf');
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(), '%PDF');
  headers['x-company-id'] = user.companies.find(c => c._id !== user.companyId)._id;
  assert.equal((await (await get('/billing')).json()).plan.name, 'Starter');
  assert.equal((await get('/invoices/' + invoices[0]._id)).status, 404);
  assert.equal((await fetch(base + '/invoices', { headers, method: 'POST' })).status, 503);
});
