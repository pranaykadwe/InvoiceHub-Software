import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { database, closePostgres } from '../src/config/postgres.js';
import { seedDatabase } from '../src/seedData.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { localPostgres } from './localPostgres.js';

test('staging HTTP health, explicit CORS and preview write gate', async t => {
  const stop=await localPostgres({tls:true});
  let server;
  t.after(async()=>{
    if (server) await new Promise(resolve=>server.close(resolve));
    await stop();
  });
  await seedDatabase({clearExisting:false});
  await database().query(await readFile(new URL('../../supabase/ops/runtime-role.sql',import.meta.url),'utf8'));
  const url = new URL(process.env.DATABASE_URL);
  url.username = 'invoicehub_api';
  url.password = randomBytes(32).toString('hex');
  await database().query("ALTER ROLE invoicehub_api PASSWORD '" + url.password + "'");
  await closePostgres();
  process.env.DATABASE_URL = url.toString();
  assert.equal((await database().query("SELECT current_user")).rows[0].current_user,'invoicehub_api');
  assert.equal((await database().query('SELECT count(*)::int n FROM invoicehub.users')).rows[0].n > 0,true);
  await assert.rejects(database().query('DELETE FROM invoicehub.invoices WHERE false'), {code:'42501'});
  await assert.rejects(database().query('CREATE TABLE invoicehub.forbidden(id text)'), {code:'42501'});
  process.env.VERCEL_ENV='preview';
  process.env.VERCEL_URL='test-unique.vercel.app';
  process.env.VERCEL='1'; process.env.NODE_ENV='production';
  process.env.JWT_SECRET='test-only-secret-that-is-long-enough-123456';
  process.env.FRONTEND_URL='https://staging.example.test';
  process.env.MIGRATION_PREVIEW='true';
  const {default:app}=await import('../../api/server.js');
  server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));

  const base=`http://127.0.0.1:${server.address().port}`;
  const health=await fetch(base+'/api/health',{headers:{Origin:'https://staging.example.test'}});
  assert.equal(health.status,200); assert.equal((await health.json()).database,'postgresql');
  assert.equal(health.headers.get('access-control-allow-origin'),'https://staging.example.test');
  const unique=await fetch(base+'/api/health',{headers:{Origin:'https://test-unique.vercel.app'}});
  assert.equal(unique.headers.get('access-control-allow-origin'),'https://test-unique.vercel.app');
  const other=await fetch(base+'/api/health',{headers:{Origin:'https://other.vercel.app'}});
  assert.equal(other.status,403);
  const preflight=await fetch(base+'/api/products',{method:'OPTIONS',headers:{Origin:'https://staging.example.test','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-company-id'}});
  assert.equal(preflight.status,204); assert.equal(preflight.headers.get('access-control-allow-origin'),'https://staging.example.test');
  const blocked=await fetch(base+'/api/products',{headers:{Origin:'https://unapproved.example.test'}});
  assert.equal(health.headers.get('cache-control'),'private, no-store');
  assert.equal(blocked.status,403);
  const demo=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({identifier:'admin@invoicehub.in',password:'password123'})});
  assert.equal(demo.status,401);
  const disabled=await fetch(base+'/api/auth/send-otp',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal(disabled.status,503);
  assert.equal(blocked.headers.get('access-control-allow-origin'),null);
  const mutation=await fetch(base+'/api/products',{method:'POST',headers:{Origin:'https://staging.example.test','Content-Type':'application/json'},body:'{}'});
  assert.equal(mutation.status,503); assert.match((await mutation.json()).message,/read-only/);
});
