import { randomBytes } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { database, closePostgres } from '../src/config/postgres.js';
import { hostedErrors } from '../src/config/hosting.js';
import { installDemo, makeDemoCredentials } from '../src/scripts/demo.js';
import { localPostgres } from './localPostgres.js';

test('demo accounts are private, writable by plan, and support invited registration and recovery', async t => {
  const stop = await localPostgres({ tls: true });
  let server;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await stop();
  });
  const url = new URL(process.env.DATABASE_URL);
  url.username = 'invoicehub_demo_api';
  url.password = randomBytes(32).toString('hex');
  const owner = await database().connect();
  const keys = makeDemoCredentials();
  try {
    await owner.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role');
    const counts = await installDemo(owner, url.password, keys);
    assert.equal(counts.users, 4);
    assert.equal(counts.invoices, 248);
    assert.equal((await owner.query('SELECT count(*)::int n FROM invoicehub.invoices')).rows[0].n, 0);
  } finally { owner.release(); }
  await closePostgres();
  Object.assign(process.env, {
    DATABASE_URL: url.href, VERCEL_ENV: 'preview', VERCEL: '1', NODE_ENV: 'production',
    MIGRATION_PREVIEW: 'false', INVOICEHUB_DEMO: 'true', JWT_SECRET: randomBytes(40).toString('hex'),
    FRONTEND_URL: 'https://invoices.example.test',
  });
  assert.deepEqual(hostedErrors(), []);
  assert.deepEqual(hostedErrors({ ...process.env, VERCEL_ENV: 'preview' }), []);
  assert.ok(hostedErrors({ ...process.env, VERCEL_ENV: 'preview', INVOICEHUB_DEMO: 'false' }).length);
  assert.ok(hostedErrors({ ...process.env, VERCEL_ENV: 'preview', DATABASE_URL: url.href.replace('invoicehub_demo_api','invoicehub_api') }).length);
  assert.ok(hostedErrors({ ...process.env, INVOICEHUB_DEMO: 'false' }).length);
  assert.ok(hostedErrors({ ...process.env, DATABASE_URL: url.href.replace('invoicehub_demo_api','invoicehub_api') }).length);
  await assert.rejects(database().query('SELECT 1 FROM invoicehub.users LIMIT 0'), { code: '42501' });
  const { default: app } = await import('../../api/server.js');
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const api = async (path, session, body, expected = 200) => {
    const headers = { 'Content-Type': 'application/json' };
    if (session) Object.assign(headers, { Authorization: 'Bearer ' + session.token, 'x-company-id': session.user.companyId });
    const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body) });
    const data = await res.json();
    assert.equal(res.status, expected, path + ' ' + (data.message || res.status));
    return data;
  };
  const login = ({ email, password }, status) => api('/auth/login', null, { email, password }, status);
  assert.equal((await api('/health')).demo, true);
  await api('/auth/login', null, { showcase: true }, 400);
  await login({email:keys.accounts[0].email, password:'wrong'},401);
  let first;
  for (const account of keys.accounts) {
    const session = await login(account);
    assert.equal(session.user.companies.length, 1);
    const billing = await api('/billing', session);
    const inactive = account.plan === 'Inactive';
    assert.equal(billing.plan?.name || 'Inactive', account.plan);
    if (first) await api('/dashboard', { ...session, user:first.user }, undefined, 403);
    first ??= session;
    const { invoices } = await api('/invoices', session);
    const inv = invoices[0];
    const shopId = inv.shopId._id || inv.shopId;
    const productId = inv.items[0].productId;
    await api('/invoices', session, {shopId, items:[{productId, looseUnits:1}]}, inactive ? 402 : 201);
    if (!inactive) assert.equal((await api('/billing',session)).usage.month, billing.usage.month + 1);
  }
  const registration = { name:'Test owner', email:'owner@example.test', password: randomBytes(18).toString('hex'),
    companyName:'Test shop', stateCode:'27', stateName:'Maharashtra', invite:keys.invites[0].code, plan:'Scale' };
  await api('/auth/register', null, {...registration,invite:'invalid'},403);
  const {recoveryKey} = await api('/auth/register',null,registration,201);
  await api('/auth/register',null,{...registration,email:'another@example.test'},403);
  const fresh = await login(registration);
  assert.equal((await api('/billing',fresh)).plan.name,'Starter');
  assert.equal((await api('/invoices',fresh)).invoices.length,0);
  const change = {email:registration.email, password:randomBytes(18).toString('hex'),recoveryKey};
  await api('/auth/reset-password',null,change);
  await api('/auth/reset-password',null,change,403);
  await api('/dashboard',fresh,undefined,401);
  await login(registration,401);
  await login(change);
});
