import test from 'node:test';
import assert from 'node:assert/strict';
import { localPostgres } from './localPostgres.js';
import { database } from '../src/config/postgres.js';
import { connectDB } from '../src/config/db.js';
import StockInward from '../src/models/StockInward.js';
import { migrate } from '../src/scripts/migratePostgres.js';

test('reversal migration preserves existing inward records and is repeatable', async t => {
  const stop = await localPostgres();
  t.after(stop);
  const db = database();
  // Reconstruct the pre-migration schema in this disposable database only.
  await db.query('ALTER TABLE invoicehub.stockinwards DROP COLUMN "reversedAt", DROP COLUMN "reversedBy"');
  await db.query('DELETE FROM invoicehub.schema_migrations WHERE name = $1', ['202612120003_stock_inward_reversal.sql']);
  await db.query('INSERT INTO invoicehub.companies ("_id", "name", "stateCode", "stateName") VALUES ($1,$2,$3,$4)', ['test-company','Fixture','27','Maharashtra']);
  await db.query('INSERT INTO invoicehub.stockinwards ("_id","companyId","inwardNumber","items","totalUnits") VALUES ($1,$2,$3,$4,$5)', ['old-inward','test-company','OLD-1',JSON.stringify([{productId:'old-product',totalUnits:9}]),9]);
  // Only local read-only previews may load the pre-migration receipt shape.
  await assert.rejects(connectDB(), {code:'42703'});
  process.env.MIGRATION_PREVIEW = 'true';
  await connectDB();
  assert.equal((await StockInward.find({}).lean())[0].inwardNumber, 'OLD-1');
  delete process.env.MIGRATION_PREVIEW;
  await migrate();
  await migrate();
  await connectDB();
  const {rows} = await db.query('SELECT "inwardNumber", "items", "totalUnits", "reversedAt", "reversedBy" FROM invoicehub.stockinwards WHERE "_id" = $1', ['old-inward']);
  assert.equal(rows.length,1);
  assert.equal(rows[0].inwardNumber,'OLD-1');
  assert.equal(Number(rows[0].totalUnits),9);
  assert.equal(rows[0].items[0].productId,'old-product');
  assert.equal(rows[0].reversedAt,null);
  assert.equal(rows[0].reversedBy,null);
  const history = await db.query('SELECT count(*) AS n FROM invoicehub.schema_migrations WHERE name=$1',['202612120003_stock_inward_reversal.sql']);
  assert.equal(Number(history.rows[0].n),1);
});
