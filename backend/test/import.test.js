import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { localPostgres } from './localPostgres.js';
import { importRecords } from '../src/scripts/importMongo.js';
import { database } from '../src/config/postgres.js';

test('Import verifies every field, rejects drift and rolls back all rows', async t => {
  t.after(await localPostgres());
  const companyId = new ObjectId();
  const data = {
    companies:[{_id:companyId,name:'Sample',stateCode:'27',stateName:'Maharashtra'}],
    users:[{_id:new ObjectId(),name:'Example',companyId,companies:[companyId],
      password:'unchanged-hash',createdAt:new Date(),isActive:true}],
    invoiceusages:[{_id:'sample',days:{'01':5},total:5}],
  };
  let reads = 0;
  const source = {
    listCollections:()=>({toArray:async()=>Object.keys(data).map(name=>({name}))}),
    collection:name=>({find:()=>({sort:()=>({toArray:async()=>{
      if (name==='companies' && ++reads===2) data.companies[0].name='Changed';
      return data[name];
    }})})}),
  };
  await assert.rejects(importRecords(source),/changed during/);
  assert.equal((await database().query('SELECT * FROM invoicehub.users')).rowCount,0);
  const summary = await importRecords(source);
  assert.equal(summary.users,1);
  assert.deepEqual(await importRecords(source),summary);
  assert.deepEqual(await importRecords(source,{verifyOnly:true}),summary);
  data.users[0].password = 'different';
  await assert.rejects(importRecords(source),/Verification failed/);
  assert.equal((await database().query('SELECT password FROM invoicehub.users')).rows[0].password,'unchanged-hash');
});
