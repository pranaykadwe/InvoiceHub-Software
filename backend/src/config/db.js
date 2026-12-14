import { database, closePostgres } from './postgres.js';
import { hosted, hostedErrors, readOnlyPreview } from './hosting.js';

export async function connectDB() {
  if (hosted() && hostedErrors().length) throw new Error('Run config:check before starting the hosted API.');
  const db = database();
  if (hosted() || !readOnlyPreview()) {
    await db.query('SELECT "reversedAt", "reversedBy" FROM invoicehub.stockinwards LIMIT 0');
  } else {
    await db.query('SELECT 1 FROM invoicehub.stockinwards LIMIT 0');
  }
  await db.query('SELECT 1 FROM invoicehub.companies LIMIT 0');
  if (hosted()) {
    const { rows: [role] } = await db.query(`
      SELECT current_user = 'invoicehub_api' AND NOT rolsuper AND NOT rolbypassrls
        AND NOT has_schema_privilege('invoicehub', 'CREATE')
        AND NOT has_table_privilege('invoicehub.schema_migrations', 'INSERT, UPDATE, DELETE, TRUNCATE')
        AND has_function_privilege('invoicehub.reserve_invoice(text,timestamptz,integer,integer)', 'EXECUTE')
        AS safe FROM pg_roles WHERE rolname = current_user`);
    if (!role?.safe) throw new Error('Unexpected InvoiceHub runtime permissions.');
  }
}
export const closeDB = closePostgres;
