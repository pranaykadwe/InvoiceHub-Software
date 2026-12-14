import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';

const scope = new AsyncLocalStorage();
let pool;

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL for the InvoiceHub PostgreSQL database.');
  if (!pool) {
    const url = new URL(process.env.DATABASE_URL);
    const ca = process.env.DATABASE_CA_PEM?.replaceAll('\\n', '\n');
    if (ca) {
      // A TLS parameter in a pg URL overrides the explicit ssl options.
      if ([...url.searchParams.keys()].some(k => /^ssl/.test(k) && k !== 'sslmode')) {
        throw new Error('Use one database CA source.');
      }
      url.searchParams.delete('sslmode');
    }
    pool = new pg.Pool({
      connectionString: url.toString(),
      ...(ca ? { ssl: { ca, rejectUnauthorized: true } } : {}),
      max: process.env.VERCEL ? 2 : 5,
      connectionTimeoutMillis: 12000,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
    });
    pool.on('error', error => console.error('Idle database connection failed', error.code));
  }
  return scope.getStore() || pool;
}
export async function transaction(work) {
  if (scope.getStore()) return work();
  const client = await database().connect();
  // A pg client can run one query at a time. Queue queries even when the
  // service loads related records with Promise.all inside this transaction.
  let pending = Promise.resolve();
  let closed = false;
  const tx = {
    query(...args) {
      if (closed) return Promise.reject(new Error('Transaction has ended'));
      const result = pending.then(() => client.query(...args));
      pending = result.catch(() => {});
      return result;
    },
  };
  try {
    await client.query('BEGIN');
    const result = await scope.run(tx, work);
    closed = true;
    await pending;
    const commit = await client.query('COMMIT');
    if (commit.command !== 'COMMIT') throw new Error('Database transaction rolled back');
    return result;
  } catch (err) {
    closed = true;
    await pending;
    await client.query('ROLLBACK');
    throw err;
  } finally { client.release(); }
}
export async function closePostgres() {
  await pool?.end();
  pool = undefined;
}

// Bulk order approval may catch one invoice failure and continue the batch.
export async function invoiceTransaction(work) {
  if (!scope.getStore()) return transaction(work);
  const client = database();
  await client.query('SAVEPOINT issue_invoice');
  try {
    const result = await work();
    await client.query('RELEASE SAVEPOINT issue_invoice');
    return result;
  } catch (err) {
    await client.query('ROLLBACK TO SAVEPOINT issue_invoice');
    await client.query('RELEASE SAVEPOINT issue_invoice');
    throw err;
  }
}
