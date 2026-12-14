// Read-only compatibility check. It never creates or modifies database objects.
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { database, closePostgres } from '../config/postgres.js';

try {
  const dir = new URL('../../../supabase/migrations/', import.meta.url);
  const files = (await readdir(dir)).filter(name => name.endsWith('.sql')).sort();
  const { rows: [{ history }] } = await database().query("SELECT to_regclass('invoicehub.schema_migrations') AS history");
  if (!history) throw new Error('Application migration history is missing; target is not verified.');
  const { rows } = await database().query('SELECT name, checksum FROM invoicehub.schema_migrations ORDER BY name');
  const applied = new Map(rows.map(row => [row.name, row.checksum]));
  let problems = 0;
  for (const name of files) {
    const sql = await readFile(new URL(name, dir), 'utf8');
    const hash = createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
    const status = !applied.has(name) ? 'PENDING' : applied.get(name) === hash ? 'MATCH' : 'CHECKSUM MISMATCH';
    console.log(`${status} ${name}`);
    if (status !== 'MATCH') problems++;
    applied.delete(name);
  }
  for (const name of applied.keys()) { console.log(`UNKNOWN APPLIED MIGRATION ${name}`); problems++; }
  if (problems) { console.error('Schema history is not fully compatible; do not deploy.'); process.exitCode = 1; }
  else console.log('Migration history matches local files. This does not prove schema integrity or tenant isolation.');
} catch (error) {
  console.error('Unable to verify migration history:', error.message);
  process.exitCode = 1;
} finally { await closePostgres(); }
