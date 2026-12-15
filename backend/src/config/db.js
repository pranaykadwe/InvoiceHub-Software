import { database, closePostgres } from './postgres.js';
import { hosted, hostedErrors, readOnlyPreview, showcase } from './hosting.js';

export async function connectDB() {
  if (hosted() && hostedErrors().length) throw new Error('Run config:check before starting the hosted API.');
  const db = database();
  if (showcase()) {
    const { rows: [role] } = await db.query(`
      SELECT current_user = 'invoicehub_showcase' AND NOT rolsuper AND NOT rolbypassrls
        AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolinherit
        AND NOT has_schema_privilege('invoicehub', 'USAGE, CREATE')
        AND NOT has_schema_privilege('invoicehub_showcase', 'CREATE')
        AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = r.oid)
        AND NOT EXISTS (
          SELECT 1 FROM pg_class t
          WHERE t.relnamespace = 'invoicehub_showcase'::regnamespace AND t.relkind IN ('r','p')
            AND (NOT t.relrowsecurity OR has_table_privilege(t.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER')
              OR has_any_column_privilege(t.oid, 'INSERT, UPDATE'))
        ) AS safe FROM pg_roles r WHERE rolname = current_user`);
    if (!role?.safe) throw new Error('Unexpected showcase permissions.');
    await db.query('SELECT 1 FROM invoicehub_showcase.companies LIMIT 0');
    return;
  }
  if (hosted() || !readOnlyPreview()) {
    await db.query('SELECT "reversedAt", "reversedBy" FROM invoicehub.stockinwards LIMIT 0');
  } else {
    await db.query('SELECT 1 FROM invoicehub.stockinwards LIMIT 0');
  }
  await db.query('SELECT 1 FROM invoicehub.companies LIMIT 0');
  if (hosted()) {
    const { rows: [role] } = await db.query(`
      SELECT current_user::text = $1::text AND NOT rolsuper AND NOT rolbypassrls
        AND NOT rolcreatedb AND NOT rolcreaterole
        AND NOT has_schema_privilege('invoicehub', 'CREATE')
        AND NOT has_table_privilege('invoicehub.schema_migrations', 'INSERT, UPDATE, DELETE, TRUNCATE')
        AND has_function_privilege('invoicehub.reserve_invoice(text,timestamptz,integer,integer)', 'EXECUTE') = (NOT $2::boolean)
        AND (NOT $2::boolean OR (
          NOT has_table_privilege('invoicehub.otpverifications', 'SELECT')
          AND NOT EXISTS (
            SELECT 1 FROM pg_class t
            WHERE t.relnamespace = 'invoicehub'::regnamespace AND t.relkind IN ('r','p')
              AND (has_table_privilege(t.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER')
                OR has_any_column_privilege(t.oid, 'INSERT, UPDATE'))
          )
        )) AS safe FROM pg_roles WHERE rolname = current_user`,
      [readOnlyPreview() ? 'invoicehub_preview' : 'invoicehub_api', readOnlyPreview()]);
    if (!role?.safe) throw new Error('Unexpected InvoiceHub runtime permissions.');
  }
}
export const closeDB = closePostgres;
