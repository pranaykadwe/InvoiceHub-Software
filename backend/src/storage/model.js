import { hosted, readOnlyPreview, showcase } from '../config/hosting.js';
import mongoose from 'mongoose';
import { database, transaction } from '../config/postgres.js';
import { identifier, modelFields, sqlValue } from './fields.js';
import { queryBuilder } from './query.js';

// Reuse the existing validators, password hooks, projections and relationship population.
// These collection operations persist to typed PostgreSQL tables, including for lean queries.
export function defineModel(name, schema) {
  const model = mongoose.model(name, schema, undefined, { autoCreate:false, autoIndex:false });
  const fields = modelFields(model);
  const nameSql = identifier(model.collection.name);
  const table = () => (showcase() ? 'invoicehub_showcase.' : 'invoicehub.') + nameSql;

  async function execute(sql, params) {
    try { return await database().query(sql, params); }
    catch (error) {
      if (error.code === '23505') {
        const duplicate = new Error('A record with that identifier already exists');
        duplicate.code = 11000;
        throw duplicate;
      }
      throw error;
    }
  }
  function decode(row) {
    for (const [key, value] of Object.entries(row)) {
      if (value !== null && fields.get(key)?.type === 'numeric') row[key] = Number(value);
    }
    return row;
  }
  async function select(filter, opts = {}, lock = false) {
    const b = queryBuilder(fields);
    // A local read-only preview can inspect stock receipts before migration 3.
    // Selecting the physical row keeps new fields when present. Other models
    // must always respect their field projections (especially user passwords).
    const previewRow = name === 'StockInward' && !hosted() && readOnlyPreview() &&
      !Object.keys(opts.projection || {}).length;
    let sql = 'SELECT ' + (previewRow ? '*' : b.projection(opts.projection)) + ' FROM ' + table() + ' WHERE ' + b.filter(filter) + b.order(opts.sort);
    if (opts.limit) sql += ' LIMIT ' + b.param(Math.abs(opts.limit));
    if (opts.skip) sql += ' OFFSET ' + b.param(opts.skip);
    if (lock) sql += ' FOR UPDATE';
    return (await execute(sql,b.values)).rows.map(decode);
  }
  async function insert(document) {
    const keys = Object.keys(document).filter(k => fields.has(k) && document[k] !== undefined);
    const b = queryBuilder(fields);
    const params = keys.map(k => b.param(sqlValue(document[k], fields.get(k).type)));
    await execute('INSERT INTO ' + table() + ' (' + keys.map(b.column).join(', ') + ') VALUES (' + params.join(', ') + ')', b.values);
    return { acknowledged:true, insertedId:document._id };
  }
  function changes(row, update, creating) {
    const modified = new Set();
    for (const [operator, entries] of Object.entries(update)) {
      if (operator === '$setOnInsert' && !creating) continue;
      for (const [key,value] of Object.entries(entries)) {
        const [root,...parts] = key.split('.');
        if (!fields.has(root) || parts.some(p => ['__proto__','prototype','constructor'].includes(p))) throw new Error('Invalid update field: ' + key);
        if (root === '_id' && !creating) continue;
        let obj = row;
        const path = [root,...parts];
        for (const p of path.slice(0,-1)) { obj[p] ??= {}; obj = obj[p]; }
        const leaf = path.at(-1);
        if (operator === '$set' || operator === '$setOnInsert') obj[leaf] = value;
        else if (operator === '$unset') { if (parts.length) delete obj[leaf]; else obj[leaf] = null; }
        else if (operator === '$inc') obj[leaf] = Number(obj[leaf] || 0) + value;
        else if (operator === '$push' || operator === '$addToSet') {
          const arr = obj[leaf] ??= [];
          for (const item of value?.$each ?? [value]) {
            if (operator === '$push' || !arr.some(x => String(x) === String(item))) arr.push(item);
          }
        } else throw new Error('Unsupported database update: ' + operator);
        modified.add(root);
      }
    }
    return [...modified];
  }
  async function update(filter, patch, opts = {}, multiple = false) {
    return transaction(async () => {
      if (opts.upsert) {
        if (filter._id == null) throw new Error('Upserts require an explicit primary key');
        await execute('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [table() + '/' + filter._id]);
      }
      const rows = await select(filter, { limit:multiple ? 0 : 1, sort:opts.sort }, true);
      if (!rows.length && opts.upsert) {
        const row = Object.fromEntries(Object.entries(filter).filter(([k,v]) => fields.has(k) && (typeof v !== 'object' || v?._bsontype)));
        changes(row,patch,true);
        await insert(row);
        return { matchedCount:0, modifiedCount:0, upsertedId:row._id, after:row };
      }
      let before, after;
      for (const row of rows) {
        before = structuredClone(row);
        const keys = changes(row,patch,false);
        if (keys.length) {
          const b = queryBuilder(fields);
          const set = keys.map(k => b.column(k) + '=' + b.param(sqlValue(row[k], fields.get(k).type)));
          await execute('UPDATE ' + table() + ' SET ' + set.join(', ') + ' WHERE "_id"=' + b.param(String(row._id)), b.values);
        }
        after = row;
      }
      return { acknowledged:true, matchedCount:rows.length, modifiedCount:rows.length, before, after };
    });
  }
  async function remove(filter, one) {
    const b = queryBuilder(fields);
    const predicate = b.filter(filter);
    const where = one ? '"_id" IN (SELECT "_id" FROM ' + table() + ' WHERE ' + predicate + ' LIMIT 1 FOR UPDATE)' : predicate;
    const {rows} = await execute('DELETE FROM ' + table() + ' WHERE ' + where + ' RETURNING *', b.values);
    return { acknowledged:true, deletedCount:rows.length, row:rows[0] && decode(rows[0]) };
  }
  Object.assign(model.collection, {
    find(filter,opts) { return { toArray:() => select(filter,opts) }; },
    async findOne(filter,opts) { return (await select(filter,{ ...opts,limit:1 }))[0] ?? null; },
    async countDocuments(filter) {
      const b = queryBuilder(fields);
      return Number((await execute('SELECT count(*) AS n FROM ' + table() + ' WHERE ' + b.filter(filter),b.values)).rows[0].n);
    },
    insertOne:insert,
    insertMany(docs) { return transaction(async () => {
      for (const doc of docs) await insert(doc);
      return { acknowledged:true, insertedCount:docs.length, insertedIds:Object.fromEntries(docs.map((d,i)=>[i,d._id])) };
    }); },
    updateOne:update,
    updateMany:(filter,patch,opts) => update(filter,patch,opts,true),
    async findOneAndUpdate(filter,patch,opts={}) {
      const result = await update(filter,patch,opts);
      return (opts.returnDocument === 'after' ? result.after : result.before) ?? null;
    },
    deleteOne:filter => remove(filter,true),
    deleteMany:filter => remove(filter,false),
    async findOneAndDelete(filter) { return (await remove(filter,true)).row ?? null; },
    aggregate(stages) { return { toArray:async () => {
      const [match, group] = stages;
      if (stages.length !== 2 || !match.$match || !group.$group) throw new Error('Unsupported report');
      const b = queryBuilder(fields);
      const key = b.column(group.$group._id.slice(1));
      const outputs = Object.entries(group.$group).filter(([k])=>k !== '_id');
      const sums = outputs.map(([k,s]) => (s.$sum === 1 ? 'count(*)' : 'coalesce(sum(' + b.column(s.$sum.slice(1)) + '),0)') + ' AS ' + identifier(k));
      const {rows} = await execute('SELECT ' + key + ' AS "_id", ' + sums.join(', ') + ' FROM ' + table() + ' WHERE ' + b.filter(match.$match) + ' GROUP BY ' + key,b.values);
      for (const row of rows) for (const [k] of outputs) row[k] = Number(row[k]);
      return rows;
    } }; },
  });
  return model;
}
