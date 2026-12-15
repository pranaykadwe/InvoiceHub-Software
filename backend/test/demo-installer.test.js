import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { localPostgres } from './localPostgres.js';
import { database } from '../src/config/postgres.js';

const exec = promisify(execFile);
test('operator installer creates only an isolated demo and privately saves its credentials', async t => {
  const stop = await localPostgres({tls:true});
  const dir = await mkdtemp(join(tmpdir(), 'invoicehub-installer-test-'));
  t.after(async () => { await stop(); await rm(dir,{recursive:true,force:true}); });
  await database().query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role');
  const file = join(dir,'credentials.json');
  const args = ['src/scripts/installDemo.js','--install-isolated-demo'];
  const env = {...process.env, INVOICEHUB_DEMO_CREDENTIALS_FILE:file};
  const result = await exec(process.execPath,args,{env});
  const keys = JSON.parse(await readFile(file,'utf8'));
  assert.equal(keys.accounts[0].email,'admin@sunrise.example');
  assert.equal(keys.accounts[0].plan,'Growth');
  assert.ok(!result.stdout.includes(keys.accounts[0].password));
  assert.equal((await database().query('SELECT count(*)::int n FROM invoicehub_demo.users')).rows[0].n,4);
  assert.equal((await database().query('SELECT count(*)::int n FROM invoicehub.users')).rows[0].n,0);
  await assert.rejects(exec(process.execPath,args,{env}));
});
