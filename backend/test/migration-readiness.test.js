import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { localPostgres } from './localPostgres.js';
import { database } from '../src/config/postgres.js';
const exec = promisify(execFile);

test('read-only migration check detects pending, mismatched and unknown migrations', async t => {
  const stop = await localPostgres(); t.after(stop);
  const run = async () => {
    try { const result = await exec(process.execPath, ['src/scripts/checkMigrations.js']); return { status: 0, text: result.stdout + result.stderr }; }
    catch (e) { return { status: e.code, text: e.stdout + e.stderr }; }
  };
  let result = await run();
  assert.equal(result.status, 0, result.text);
  const db = database();
  const name = '202612120003_stock_inward_reversal.sql';
  const original = (await db.query('SELECT checksum FROM invoicehub.schema_migrations WHERE name=$1',[name])).rows[0].checksum;
  await db.query('DELETE FROM invoicehub.schema_migrations WHERE name=$1',[name]);
  result = await run(); assert.equal(result.status,1); assert.match(result.text,/PENDING/);
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM invoicehub.schema_migrations WHERE name=$1',[name])).rows[0].n),0);
  await db.query('INSERT INTO invoicehub.schema_migrations(name,checksum) VALUES ($1,$2)',[name,'wrong']);
  result = await run(); assert.equal(result.status,1); assert.match(result.text,/CHECKSUM MISMATCH/);
  await db.query('UPDATE invoicehub.schema_migrations SET checksum=$2 WHERE name=$1',[name,original]);
  await db.query('INSERT INTO invoicehub.schema_migrations(name,checksum) VALUES ($1,$2)',['unexpected.sql','x']);
  result = await run(); assert.equal(result.status,1); assert.match(result.text,/UNKNOWN APPLIED MIGRATION/);
});
