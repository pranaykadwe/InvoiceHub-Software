import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { database, transaction, closePostgres } from '../config/postgres.js';

export async function migrate() {
  const directory = new URL('../../../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(directory)).filter(f => f.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(name, directory), 'utf8');
    const hash = createHash('sha256').update(sql.replaceAll('\r\n','\n')).digest('hex');
    await transaction(async () => {
      const db = database();
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended('invoicehub:migrations',0))");
      const {rows:[{history}]} = await db.query("SELECT to_regclass('invoicehub.schema_migrations') AS history");
      if (history) {
        const previous = (await db.query('SELECT checksum FROM invoicehub.schema_migrations WHERE name=$1',[name])).rows[0];
        if (previous?.checksum === hash) return;
        if (previous) throw new Error('Applied migration has changed: ' + name);
      }
      await db.query(sql);
      if (!history) await db.query('CREATE TABLE invoicehub.schema_migrations(name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz DEFAULT now())');
      await db.query('INSERT INTO invoicehub.schema_migrations(name,checksum) VALUES ($1,$2)',[name,hash]);
    });
  }
}
if (process.argv[1]?.endsWith('migratePostgres.js')) {
  try { await migrate(); console.log('InvoiceHub schema is current.'); }
  catch (err) { console.error(err.message); process.exitCode=1; }
  finally { await closePostgres(); }
}
