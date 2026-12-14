import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import EmbeddedPostgres from 'embedded-postgres';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import { migrate } from '../src/scripts/migratePostgres.js';
import { database, closePostgres } from '../src/config/postgres.js';

// pg.Pool.end can resolve after scheduling client.end(), before every socket
// actually closes. Wait for removal before stopping the disposable cluster.
async function closeTestPool() {
  const pool = database();
  let remaining = pool.totalCount;
  let onRemove;
  const removed = new Promise(resolve => {
    if (!remaining) return resolve();
    onRemove = () => { if (--remaining === 0) resolve(); };
    pool.on('remove', onRemove);
  });
  try { await closePostgres(); await removed; }
  finally { if (onRemove) pool.off('remove', onRemove); }
}


export async function localPostgres({ tls = false } = {}) {
  // Keep the developer's .env, provider credentials and hosted flags out of tests.
  process.env.DOTENV_CONFIG_PATH = join(tmpdir(), 'invoicehub-no-env-' + randomBytes(12).toString('hex'));
  process.env.NODE_ENV = 'test';
  for (const name of ['DATABASE_CA_PEM','VERCEL_ENV','FAST2SMS_API_KEY','ALLOW_TEST_OTP',
      'RAZORPAY_WEBHOOK_SECRET','MIGRATION_PREVIEW']) delete process.env[name];
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const {port} = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const password = randomBytes(24).toString('hex');
  const databaseDir = await mkdtemp(join(tmpdir(),'invoicehub-test-'));
  const cluster = new EmbeddedPostgres({
    postgresFlags: tls ? ['-c','ssl=on'] : [],
    databaseDir, user:'postgres', password, port,
    persistent:false, autoRehydrateSymlinks:true, onLog:()=>{}, onError:()=>{},
    initdbFlags:['--encoding=UTF8','--locale=C'],
  });
  await cluster.initialise();
  if (tls) {
    const gitSsl = 'C:/Program Files/Git/usr/bin/openssl.exe';
    const openssl = process.platform === 'win32' && existsSync(gitSsl) ? gitSsl : 'openssl';
    execFileSync(openssl, ['req','-x509','-nodes','-newkey','rsa:2048','-days','1','-subj','/CN=localhost',
      '-addext','subjectAltName=IP:127.0.0.1','-keyout','server.key','-out','server.crt'], {cwd:databaseDir,stdio:'pipe'});
    process.env.DATABASE_CA_PEM = await readFile(join(databaseDir,'server.crt'),'utf8');
  }
  await cluster.start();
  process.env.DATABASE_URL = 'postgresql://postgres:' + password + '@127.0.0.1:' + port + '/postgres';
  if (tls) process.env.DATABASE_URL += '?sslmode=verify-full';
  try { await migrate(); }
  catch (err) { await closeTestPool(); await cluster.stop(); throw err; }
  return async () => { await closeTestPool(); await cluster.stop(); };
}
