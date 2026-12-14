import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { readFile } from 'node:fs/promises';
import { database, closePostgres } from '../src/config/postgres.js';
import { localPostgres } from './localPostgres.js';
import Company from '../src/models/Company.js';
import User from '../src/models/User.js';
import Product from '../src/models/Product.js';
import Principal from '../src/models/Principal.js';
import Shop from '../src/models/Shop.js';
import Invoice from '../src/models/Invoice.js';
import Payment from '../src/models/Payment.js';
import StockLedger from '../src/models/StockLedger.js';
import PlanPayment from '../src/models/PlanPayment.js';

test('distributor order-to-payment and stock-inward workflow remains consistent', async t => {
  const stop = await localPostgres();
  await database().query(await readFile(new URL('../../supabase/ops/runtime-role.sql',import.meta.url),'utf8'));
  const url = new URL(process.env.DATABASE_URL);
  url.username = 'invoicehub_api';
  url.password = randomBytes(32).toString('hex');
  await database().query("ALTER ROLE invoicehub_api PASSWORD '" + url.password + "'");
  await closePostgres();
  process.env.DATABASE_URL = url.toString();
  process.env.VERCEL = '1';
  delete process.env.MIGRATION_PREVIEW;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const {default:app} = await import('../src/server.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await stop()});
  const id = () => new mongoose.Types.ObjectId();
  const company=id(),shop=id(),product=id();
  await Company.create({_id:company,name:'Workflow fixture',stateName:'Maharashtra',stateCode:'27'});
  await Shop.create({_id:shop,companyId:company,name:'Shop',stateName:'Maharashtra',stateCode:'27',currentBalance:0});
  await Product.create({_id:product,companyId:company,name:'Product',sku:'WORKFLOW',hsnCode:'0902',unitsPerCase:1,rate:100,gstRate:5,stockQty:0});
  const principal=id();
  await Principal.create({_id:principal,companyId:company,name:'Fixture Brand',code:'BRAND'});
  await Product.updateOne({_id:product},{$set:{principalId:principal}});
  await PlanPayment.create({_id:'plink_'+id(),companyId:company,plan:'Starter',status:'paid',amountPaise:79900,startsAt:new Date(Date.now()-86400000),endsAt:new Date(Date.now()+86400000),checkoutUrl:'https://example.invalid'});
  const tokens={};
  for(const role of ['admin','staff','salesman','accountant']) {
    const uid=id(); await User.collection.insertOne({_id:uid,companyId:company,role,name:role,password:'fixture',isActive:true});
    tokens[role]=jwt.sign({userId:uid},process.env.JWT_SECRET);
  }
  const base=`http://127.0.0.1:${server.address().port}/api`;
  async function request(role,method,path,body) {
    const r=await fetch(base+path,{method,headers:{'content-type':'application/json',authorization:'Bearer '+tokens[role]},body:JSON.stringify(body)});
    return {status:r.status,body:await r.json()};
  }
  const inward=await request('staff','POST','/stock-inward',{supplierName:'Supplier',items:[{productId:product,looseUnits:6}]});
  assert.equal(inward.status,201,JSON.stringify(inward.body));
  assert.equal((await Product.findById(product)).stockQty,6);
  const order=await request('salesman','POST','/orders',{shopId:shop,items:[{productId:product,looseUnits:2}]});
  assert.equal(order.status,201,JSON.stringify(order.body));
  const orderId=order.body.order._id;
  const approval=await request('salesman','POST',`/orders/${orderId}/approve`,{});
  assert.equal(approval.status,201,JSON.stringify(approval.body));
  const invoiceId=approval.body.invoice._id;
  assert.equal((await Product.findById(product)).stockQty,4);
  assert.equal((await Shop.findById(shop)).currentBalance,210);
  const duplicateApproval=await request('staff','POST',`/orders/${orderId}/approve`,{});
  assert.equal(duplicateApproval.status,400);
  assert.equal(await Invoice.countDocuments({companyId:company,salesOrderId:orderId}),1);
  const cannotReverse=await request('staff','DELETE',`/stock-inward/${inward.body.entry._id}`,{});
  assert.equal(cannotReverse.status,409);
  assert.equal((await Product.findById(product)).stockQty,4);
  const fieldPayment=await request('salesman','POST','/payments',{invoiceId,amount:50,mode:'Cash'});
  assert.equal(fieldPayment.status,403);
  const partial=await request('accountant','POST','/payments',{invoiceId,amount:50,mode:'Cash'});
  assert.equal(partial.status,201,JSON.stringify(partial.body));
  assert.equal((await Invoice.findById(invoiceId)).balanceDue,160);
  assert.equal((await Shop.findById(shop)).currentBalance,160);
  const settle=await request('accountant','POST','/payments',{invoiceId,amount:160,mode:'UPI'});
  assert.equal(settle.status,201,JSON.stringify(settle.body));
  assert.equal((await Invoice.findById(invoiceId)).status,'PAID');
  assert.equal((await Invoice.findById(invoiceId)).balanceDue,0);
  assert.equal((await Shop.findById(shop)).currentBalance,0);
  assert.equal(await Payment.countDocuments({companyId:company,invoiceId}),2);
  const ledger=await StockLedger.find({companyId:company,productId:product});
  assert.equal(ledger.reduce((sum,l)=>sum+Number(l.quantityChange),0),4);

  // Opt-in pagination is stable, company-scoped and leaves old consumers unchanged.
  for(let index=0; index<2; index++) {
    const next=await request('staff','POST','/invoices',{shopId:shop,items:[{productId:product,looseUnits:1}]});
    assert.equal(next.status,201,JSON.stringify(next.body));
  }
  for(const [name,sku] of [['Alpha','ALPHA'],['Zulu','ZULU']])
    await Product.create({companyId:company,name,sku,hsnCode:'0902',unitsPerCase:1,rate:100,gstRate:5,stockQty:0});
  const otherCompany=id();
  await Company.create({_id:otherCompany,name:'Other',stateName:'Maharashtra',stateCode:'27'});
  await Product.create({companyId:otherCompany,name:'Other Company Product',sku:'OTHER',hsnCode:'0902',rate:100,gstRate:5,stockQty:0});
  for(const endpoint of ['/invoices','/products']) {
    const property=endpoint.slice(1);
    const unpaged=await request('admin','GET',endpoint,undefined);
    assert.equal(unpaged.status,200,JSON.stringify(unpaged.body));
    assert.equal(unpaged.body[property].length,3);
    assert.ok(!Object.hasOwn(unpaged.body,'pagination'));
    const ids=[];
    for(let page=1;page<=3;page++) {
      const response=await request('admin','GET',`${endpoint}?page=${page}&pageSize=1`,undefined);
      assert.equal(response.status,200,JSON.stringify(response.body));
      assert.deepEqual(response.body.pagination,{page,pageSize:1,total:3,totalPages:3});
      assert.equal(response.body[property].length,1);
      ids.push(String(response.body[property][0]._id));
    }
    assert.equal(new Set(ids).size,3);
    assert.deepEqual(new Set(ids),new Set(unpaged.body[property].map(x=>String(x._id))));
    const beyond=await request('admin','GET',`${endpoint}?page=4&pageSize=1`,undefined);
    assert.equal(beyond.body[property].length,0);
    for(const bad of ['page=0','page=-1','page=abc','pageSize=101','pageSize=2.5','page=100002&pageSize=1']) {
      const response=await request('admin','GET',`${endpoint}?${bad}`,undefined);
      assert.equal(response.status,400,`${endpoint}?${bad}: ${JSON.stringify(response.body)}`);
    }
  }
  const productStats=await request('admin','GET','/products?page=1&pageSize=1&sortBy=name&sortDir=asc',undefined);
  assert.deepEqual(productStats.body.stats,{totalCount:3,activeCount:3,inactiveCount:0,principalsCount:1});
  assert.equal(productStats.body.products[0].sku,'ALPHA');
  const reverseSort=await request('admin','GET','/products?page=1&pageSize=1&sortBy=name&sortDir=desc',undefined);
  assert.equal(reverseSort.body.products[0].sku,'ZULU');
  const badSort=await request('admin','GET','/products?page=1&sortBy=__proto__',undefined);
  assert.equal(badSort.status,400);
  const literalSearch=await request('admin','GET','/products?page=1&search=%5B',undefined);
  assert.equal(literalSearch.status,200,JSON.stringify(literalSearch.body));
  assert.equal(literalSearch.body.pagination.total,0);
  const filtered=await request('admin','GET','/products?page=1&pageSize=1&search=Alpha',undefined);
  assert.equal(filtered.status,200);
  assert.equal(filtered.body.pagination.total,1);
  assert.equal(filtered.body.products[0].sku,'ALPHA');
  const inferred=await request('admin','GET','/invoices?page=1&pageSize=100&status=UNPAID',undefined);
  assert.equal(inferred.status,200);
  assert.equal(inferred.body.invoices.length,2);
  for(const invoice of inferred.body.invoices) {
    assert.equal(invoice.principalName,'Fixture Brand');
    assert.equal(String(invoice.resolvedPrincipalId),String(principal));
  }
  const paidOnly=await request('admin','GET','/invoices?page=1&pageSize=1&status=PAID',undefined);
  assert.equal(paidOnly.status,200);
  assert.equal(paidOnly.body.pagination.total,1);
  assert.equal(String(paidOnly.body.invoices[0]._id),String(invoiceId));
});
