import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { localPostgres } from './localPostgres.js';
import { seedDatabase } from '../src/seedData.js';
import Invoice from '../src/models/Invoice.js';

test('PostgreSQL API smoke test on an isolated demo database', async t => {
  const stop = await localPostgres();
  let server;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await stop();
  });
  process.env.VERCEL = '1';
  process.env.MIGRATION_PREVIEW = 'true';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  await seedDatabase({ clearExisting:false });
  const { default:app } = await import('../src/server.js');
  server = app.listen(0, '127.0.0.1');
  await once(server,'listening');
  const api = 'http://127.0.0.1:' + server.address().port + '/api/';
  const login = await fetch(api + 'auth/login',{ method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({ identifier:'admin@invoicehub.in', password:'password123' }) });
  assert.equal(login.status,200);
  const { token, user } = await login.json();
  assert.ok(token && user && !user.password);
  const headers = { authorization:'Bearer ' + token };
  const { _id } = await Invoice.findOne();
  const errors = [];
  for (const path of ['health','auth/me','companies','dashboard','shops','invoices','products','orders',
    'payments','reports/daily','reports/overview','reports/gst-summary','reports/daily-sales-bills',
    'reports/sale-summary','reports/settle-bills','stock','credit','notifications','billing',
    'invoices/' + _id, 'invoices/' + _id + '/pdf']) {
    const res = await fetch(api + path,{ headers });
    if (!res.ok) errors.push([path,res.status,(await res.text()).slice(0,90)]);
    else await res.arrayBuffer();
  }
  assert.deepEqual(errors,[]);
  const tokenInUrl = await fetch(api + 'auth/me?token=' + encodeURIComponent(token));
  assert.equal(tokenInUrl.status,401);
  const forbidden = await fetch(api + 'shops',{headers:{...headers,'x-company-id':'000000000000000000000000'}});
  assert.equal(forbidden.status,403);
  const blocked = await fetch(api + 'shops', {method:'POST',headers});
  assert.equal(blocked.status,503);
});
