import 'dotenv/config';
import { MongoClient } from 'mongodb';
import mongoose from 'mongoose';
import { readdir } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { database, closePostgres, transaction } from '../config/postgres.js';
import { modelFields, identifier, sqlValue } from '../storage/fields.js';

for (const file of await readdir(new URL('../models/',import.meta.url))) await import('../models/' + file);
await import('../services/billing.js');

function normalize(value) {
  if (value instanceof Date) return value.toISOString();
  if (value?._bsontype === 'ObjectId') return value.toString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,normalize(v)]));
  return value;
}

const models = Object.values(mongoose.models);
const collections = new Map(models.map(model => [model.collection.name, modelFields(model)]));

// A small database fits in memory. Require two identical source reads around
// verification so a changed document, even with unchanged row counts, aborts.
export async function snapshot(source) {
  const names = (await source.listCollections({}, {nameOnly:true}).toArray())
    .map(c=>c.name).filter(name=>!name.startsWith('system.')).sort();
  const records = {};
  for (const name of names) {
    const fields = collections.get(name);
    if (!fields) throw new Error('Unmapped collection: ' + name);
    const docs = await source.collection(name).find({}).sort({_id:1}).toArray();
    const unknown = new Set(docs.flatMap(doc=>Object.keys(doc).filter(k=>!fields.has(k))));
    if (unknown.size) throw new Error('Unmapped fields in ' + name + ': ' + [...unknown].join(', '));
    records[name] = docs.map(normalize);
  }
  if (!records.companies?.length || !records.users?.length) throw new Error('Expected InvoiceHub companies and users.');
  return records;
}

export function counts(records) {
  return Object.fromEntries(Object.entries(records).map(([name,rows])=>[name,rows.length]));
}

// Existing rows must be identical. Never overwrite divergent data.
export async function importRecords(source, {verifyOnly=false} = {}) {
  const records = await snapshot(source);
  return transaction(async () => {
    const db = database();
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended('invoicehub:import',0))");
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query('LOCK TABLE ' + [...collections.keys()].map(n=>'invoicehub.'+identifier(n)).join(', ') + ' IN SHARE ROW EXCLUSIVE MODE');
    const results = {};
    for (const [name,fields] of collections) {
      const docs = records[name] || [];
      const table = 'invoicehub.' + identifier(name);
      const keys = [...fields.keys()];
      for (let start=0; start<docs.length; start+=150) {
        const batch = docs.slice(start,start+150);
        const params = [];
        if (!verifyOnly) {
          const rows = batch.map(doc=>'(' + keys.map(k=>'$' + params.push(sqlValue(doc[k],fields.get(k).type))).join(',') + ')');
          await db.query('INSERT INTO ' + table + ' (' + keys.map(identifier).join(',') + ') VALUES ' + rows.join(',') + ' ON CONFLICT ("_id") DO NOTHING',params);
        }
        const {rows} = await db.query('SELECT * FROM ' + table + ' WHERE "_id" = ANY($1::text[])',[batch.map(doc=>doc._id)]);
        const byId = new Map(rows.map(row=>[row._id,row]));
        for (const doc of batch) {
          const copied = byId.get(String(doc._id));
          if (!copied) throw new Error('Missing target row in ' + name);
          for (const [k,{type}] of fields) {
            const v = copied[k];
            const converted = v != null && type === 'numeric' ? Number(v) : normalize(v);
            if (!isDeepStrictEqual(converted,doc[k] ?? null)) throw new Error('Verification failed in ' + name + ' at field ' + k);
          }
        }
      }
      const total = (await db.query('SELECT count(*) FROM ' + table)).rows[0].count;
      if (Number(total) !== docs.length) throw new Error('Source or target count mismatch: ' + name);
      results[name] = docs.length;
    }
    if (!isDeepStrictEqual(records,await snapshot(source))) throw new Error('MongoDB changed during the import. Pause writes before retrying.');
    return results;
  });
}

if (process.argv[1]?.endsWith('importMongo.js')) {
  let mongo;
  try {
    if (!process.env.MIGRATION_SOURCE_URI || !process.env.MIGRATION_SOURCE_DB) throw new Error('Set MIGRATION_SOURCE_URI and MIGRATION_SOURCE_DB for the approved, read-only source.');
    mongo = new MongoClient(process.env.MIGRATION_SOURCE_URI,{serverSelectionTimeoutMS:12000});
    await mongo.connect();
    const source = mongo.db(process.env.MIGRATION_SOURCE_DB);
    const mode = process.argv[2];
    if (mode && !['--inspect','--verify'].includes(mode)) throw new Error('Invalid migration mode.');
    console.table(mode==='--inspect' ? counts(await snapshot(source)) : await importRecords(source,{verifyOnly:mode==='--verify'}));
  } catch (err) {
    console.error(err.code ? 'Migration failed: ' + err.code + ' ' + (err.table || '') + ' ' + (err.column || err.constraint || '') :
      err.message.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi,'[source]').slice(0,200));
    process.exitCode=1;
  } finally { await mongo?.close(); await closePostgres(); }
}
