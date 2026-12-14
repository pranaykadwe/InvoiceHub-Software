import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { localPostgres } from './localPostgres.js';
import Company from '../src/models/Company.js';
import User from '../src/models/User.js';
import Product from '../src/models/Product.js';
import Shop from '../src/models/Shop.js';
import StockLedger from '../src/models/StockLedger.js';
import StockInward from '../src/models/StockInward.js';
import Invoice from '../src/models/Invoice.js';
import Payment from '../src/models/Payment.js';
import PlanPayment from '../src/models/PlanPayment.js';

test('invoice edits preserve balances, stock, ledger and rollback on failure', async t => {
  const stop = await localPostgres();
  process.env.VERCEL = '1';
  delete process.env.MIGRATION_PREVIEW;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const { default: app } = await import('../src/server.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await stop(); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const id = () => new mongoose.Types.ObjectId();
  const company = id(), user = id(), a = id(), b = id(), product = id();
  await Company.create({ _id:company, name:'Test', stateName:'Maharashtra', stateCode:'27' });
  await User.collection.insertOne({ _id:user, companyId:company, role:'admin', name:'Tester', email:'tester@example.invalid', password:'fixture', isActive:true });
  for (const [_id,name] of [[a,'A'],[b,'B']]) await Shop.create({ _id, companyId:company, name, stateName:'Maharashtra', stateCode:'27', currentBalance:0 });
  await Product.create({ _id:product, companyId:company, name:'Test', sku:'TEST', hsnCode:'0902', rate:100, gstRate:5, stockQty:8 });
  await PlanPayment.create({ _id:'plink_'+id(), companyId:company, plan:'Starter', status:'paid', amountPaise:79900,
    startsAt:new Date(Date.now()-86400000), endsAt:new Date(Date.now()+86400000), checkoutUrl:'https://example.invalid' });
  const headers = { 'content-type':'application/json', authorization:'Bearer '+jwt.sign({userId:user},process.env.JWT_SECRET) };
  async function request(method,path,body,requestHeaders=headers) {
    const res = await fetch(base+path,{method,headers:requestHeaders,body:JSON.stringify(body)});
    return { status:res.status, body:await res.json() };
  }
  const newUser = await request('POST',`/companies/${company}/users`,{name:'New User',email:'new@example.invalid'});
  assert.equal(newUser.status,503);
  assert.equal(await User.countDocuments({email:'new@example.invalid'}),0);
  const otherCompany = id(), existingUser = id();
  await Company.create({_id:otherCompany,name:'Other',stateName:'Maharashtra',stateCode:'27'});
  await User.collection.insertOne({_id:existingUser,companyId:otherCompany,companies:[otherCompany],role:'admin',name:'Existing',email:'existing@example.invalid',password:'fixture',isActive:true});
  const assign = await request('POST',`/companies/${company}/users`,{email:'existing@example.invalid'});
  assert.equal(assign.status,503);
  const existing = await User.findById(existingUser);
  assert.ok(!(existing.companies || []).some(c => String(c) === String(company)));
  const initialStock = (await Product.findById(product)).stockQty;
  for (const route of [`/products/${product}`,`/masters/products/${product}`]) {
    const directStock = await request('PUT',route,{stockQty:initialStock+10});
    assert.equal(directStock.status,409,`${route}: ${JSON.stringify(directStock.body)}`);
    assert.equal((await Product.findById(product)).stockQty,initialStock);
  }
  const safeProductEdit = await request('PUT',`/products/${product}`,{name:'Updated product',stockQty:initialStock});
  assert.equal(safeProductEdit.status,200,JSON.stringify(safeProductEdit.body));
  assert.equal((await Product.findById(product)).stockQty,initialStock);
  for (const [path,sku] of [['/products','OPEN-ONE'],['/masters/products','OPEN-TWO']]) {
    const opening = await request('POST',path,{name:sku,sku,hsnCode:'0902',rate:100,gstRate:5,unitsPerCase:12,stockQty:13});
    assert.equal(opening.status,201,JSON.stringify(opening.body));
    const opened = opening.body.product || opening.body.item;
    const entries = await StockLedger.find({companyId:company,productId:opened._id});
    assert.equal(entries.length,1);
    assert.equal(entries[0].quantityChange,13);
    assert.equal(entries[0].balanceAfter,13);
    assert.equal(entries[0].cases,1);
    assert.equal(entries[0].looseUnits,1);
  }
  // Inward reversal keeps source and ledger history, and is idempotent.
  const revA = new mongoose.Types.ObjectId('000000000000000000000010'), revB = new mongoose.Types.ObjectId('000000000000000000000020');
  for (const [pid,sku] of [[revA,'REVA'],[revB,'REVB']]) await Product.create({_id:pid,companyId:company,name:sku,sku,hsnCode:'0902',rate:100,gstRate:5,stockQty:0});
  const inward = await request('POST','/stock-inward',{supplierName:'Fixture Supplier',items:[{productId:revA,looseUnits:2},{productId:revB,looseUnits:3}]});
  assert.equal(inward.status,201,JSON.stringify(inward.body));
  const inwardId = inward.body.entry._id;
  const summaryBefore = await request('GET','/stock-inward/summary',undefined);
  assert.equal(summaryBefore.status,200);
  const originalLedger = await StockLedger.find({companyId:company,referenceId:inwardId});
  assert.equal(originalLedger.length,2);
  // Simulate goods sold from one line. Earlier product updates must roll back.
  await Product.updateOne({_id:revB},{$set:{stockQty:1}});
  const insufficient = await request('DELETE',`/stock-inward/${inwardId}`,{});
  assert.equal(insufficient.status,409,JSON.stringify(insufficient.body));
  assert.equal((await Product.findById(revA)).stockQty,2);
  assert.equal((await Product.findById(revB)).stockQty,1);
  assert.equal((await StockLedger.find({companyId:company,referenceId:inwardId})).length,2);
  assert.ok(!(await StockInward.findById(inwardId)).reversedAt);
  await Product.updateOne({_id:revB},{$set:{stockQty:3}});
  const [reversal, concurrentReversal] = await Promise.all([request('DELETE',`/stock-inward/${inwardId}`,{}),request('DELETE',`/stock-inward/${inwardId}`,{})]);
  assert.equal(reversal.status,200,JSON.stringify(reversal.body));
  assert.equal(concurrentReversal.status,200,JSON.stringify(concurrentReversal.body));
  assert.deepEqual([reversal.body.alreadyReversed,concurrentReversal.body.alreadyReversed].sort(),[false,true]);
  assert.equal((await Product.findById(revA)).stockQty,0);
  assert.equal((await Product.findById(revB)).stockQty,0);
  assert.ok((await StockInward.findById(inwardId)).reversedAt);
  assert.equal((await StockLedger.find({companyId:company,referenceId:inwardId})).length,4);
  const repeated = await request('DELETE',`/stock-inward/${inwardId}`,{});
  assert.equal(repeated.status,200);
  assert.equal(repeated.body.alreadyReversed,true);
  assert.equal((await StockLedger.find({companyId:company,referenceId:inwardId})).length,4);
  const summaryAfter = await request('GET','/stock-inward/summary',undefined);
  assert.equal(summaryAfter.status,200);
  assert.equal(summaryAfter.body.totals.entryCount,summaryBefore.body.totals.entryCount-1);
  const sequenceBefore = (await Company.findById(company)).nextInvoiceSeq;
  const tamperSequence = await request('PUT',`/companies/${company}`,{nextInvoiceSeq:1});
  assert.equal(tamperSequence.status,400);
  assert.equal((await Company.findById(company)).nextInvoiceSeq,sequenceBefore);
  const settingsValid = await request('PUT',`/companies/${company}`,{tradeName:'Fixture Trade'});
  assert.equal(settingsValid.status,200,JSON.stringify(settingsValid.body));
  const reset = await request('POST','/auth/send-otp',{identifier:'tester@example.invalid',purpose:'RESET_PASSWORD',channel:'email'});
  assert.equal(reset.status,503);
  assert.ok(!Object.hasOwn(reset.body,'devOtp'));
  const items = units => [{ productId:product, looseUnits:units }];
  const created = await request('POST','/invoices',{shopId:a,items:items(1)});
  assert.equal(created.status,201, JSON.stringify(created.body));
  const invoiceId = created.body.invoice._id;
  assert.equal((await Product.findById(product)).stockQty,7);
  let result = await request('PUT',`/invoices/${invoiceId}`,{shopId:a,items:items(2)});
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal((await Product.findById(product)).stockQty,6);
  let ledger = await StockLedger.find({companyId:company,productId:product}).sort({createdAt:1});
  assert.equal(ledger.length,2);
  assert.equal(ledger[1].quantityChange,-1);
  assert.equal(ledger[1].balanceAfter,6);
  assert.equal((await Shop.findById(a)).currentBalance,210);
  result = await request('PUT',`/invoices/${invoiceId}`,{shopId:b,items:items(2)});
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal((await Shop.findById(a)).currentBalance,0);
  assert.equal((await Shop.findById(b)).currentBalance,210);
  result = await request('PUT',`/invoices/${invoiceId}`,{shopId:a,items:items(100)});
  assert.equal(result.status,409,JSON.stringify(result.body));
  assert.equal((await Product.findById(product)).stockQty,6);
  assert.equal((await Shop.findById(b)).currentBalance,210);
  assert.equal(String((await Invoice.findById(invoiceId)).shopId),String(b));
  ledger = await StockLedger.find({companyId:company,productId:product});
  assert.equal(ledger.length,2);
  // The first product update succeeds before the second fails; both it and
  // its ledger entry must roll back with the rest of the invoice edit.
  const extra = new mongoose.Types.ObjectId('000000000000000000000001');
  await Product.create({_id:extra,companyId:company,name:'Extra',sku:'EXTRA',hsnCode:'0902',rate:100,gstRate:5,stockQty:5});
  result = await request('PUT',`/invoices/${invoiceId}`,{shopId:b,items:[{productId:extra,looseUnits:1},{productId:product,looseUnits:100}]});
  assert.equal(result.status,409,JSON.stringify(result.body));
  assert.equal((await Product.findById(extra)).stockQty,5);
  assert.equal((await StockLedger.find({companyId:company,productId:extra})).length,0);
  assert.equal((await Shop.findById(b)).currentBalance,210);
  await Invoice.updateOne({_id:invoiceId},{$set:{amountPaid:50,balanceDue:160}});
  result = await request('PUT',`/invoices/${invoiceId}`,{shopId:a,items:items(2)});
  assert.equal(result.status,409,JSON.stringify(result.body));
  assert.equal(String((await Invoice.findById(invoiceId)).shopId),String(b));
  // Simulate the already-recorded payment and its corresponding receivable.
  await Shop.updateOne({_id:b},{$set:{currentBalance:160}});
  result = await request('PUT',`/invoices/${invoiceId}`,{shopId:b,items:items(1)});
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal((await Shop.findById(b)).currentBalance,55);
  assert.equal((await Product.findById(product)).stockQty,7);
  result = await request('PUT',`/invoices/${invoiceId}`,{shopId:b,items:[{productId:product,looseUnits:1,rate:1}]});
  assert.equal(result.status,409,JSON.stringify(result.body));
  assert.equal((await Shop.findById(b)).currentBalance,55);

  // Legacy payment rows can disagree with invoice.amountPaid: do not cancel.
  const legacy = await request('POST','/invoices',{shopId:a,items:items(1)});
  assert.equal(legacy.status,201,JSON.stringify(legacy.body));
  const legacyId = legacy.body.invoice._id;
  await Payment.create({companyId:company,invoiceId:legacyId,shopId:a,receiptNumber:'LEGACY-1',amount:1,mode:'Cash'});
  const legacyCancel = await request('PATCH',`/invoices/${legacyId}/cancel`,{});
  assert.equal(legacyCancel.status,409);
  assert.notEqual((await Invoice.findById(legacyId)).status,'CANCELLED');

  // All payment entry points reject overpayment and duplicate invoice rows atomically.
  const payFixture = await request('POST','/invoices',{shopId:a,items:items(1)});
  assert.equal(payFixture.status,201,JSON.stringify(payFixture.body));
  const payId = payFixture.body.invoice._id;
  const due = Number(payFixture.body.invoice.balanceDue);
  const beforePayments = await Payment.countDocuments({companyId:company});
  const beforeShop = (await Shop.findById(a)).currentBalance;
  const duplicatePayments = await request('POST','/payments/bulk-settle',{settlements:[{invoiceId:payId,amount:due,mode:'Cash'},{invoiceId:payId,amount:due,mode:'UPI'}]});
  assert.equal(duplicatePayments.status,400);
  const duplicateReports = await request('POST','/reports/settle',{settlements:[{invoiceId:payId,cash:due},{invoiceId:payId,cash:due}]});
  assert.equal(duplicateReports.status,400);
  for (const [path,payload] of [
    ['/payments',{invoiceId:payId,amount:due+0.01,mode:'Cash'}],
    ['/payments/bulk-settle',{settlements:[{invoiceId:payId,amount:due+0.01,mode:'Cash'}]}],
    ['/reports/settle',{settlements:[{invoiceId:payId,cash:due+0.01}]}],
    [`/invoices/${payId}/payments`,{amount:due+0.01,mode:'Cash'}],
  ]) {
    const response = await request('POST',path,payload);
    assert.equal(response.status,400,`${path}: ${JSON.stringify(response.body)}`);
  }
  const badNumbers = await request('POST','/reports/settle',{settlements:[{invoiceId:payId,cash:-1}]});
  assert.equal(badNumbers.status,400);
  assert.equal(await Payment.countDocuments({companyId:company}),beforePayments);
  assert.equal((await Shop.findById(a)).currentBalance,beforeShop);
  assert.equal((await Invoice.findById(payId)).balanceDue,due);
  const paid = await request('POST','/reports/settle',{settlements:[{invoiceId:payId,cash:40,cheque:due-40}]});
  assert.equal(paid.status,200,JSON.stringify(paid.body));
  assert.equal((await Invoice.findById(payId)).balanceDue,0);
  assert.equal(await Payment.countDocuments({companyId:company}),beforePayments+2);
  assert.equal((await Shop.findById(a)).currentBalance,beforeShop-due);

  // A one-paise overpayment against all open shop bills must not alter its ledger.
  const openForShop = await Invoice.find({companyId:company,shopId:a,status:{$in:['UNPAID','PENDING','PARTIAL','OVERDUE']},balanceDue:{$gt:0}});
  const shopDue = Math.round(openForShop.reduce((sum,inv)=>sum+Number(inv.balanceDue),0)*100)/100;
  const creditPaymentsBefore = await Payment.countDocuments({companyId:company});
  const creditShopBefore = (await Shop.findById(a)).currentBalance;
  const excessCredit = await request('POST',`/credit/${a}/receive-payment`,{amount:shopDue+0.01,mode:'Cash'});
  assert.equal(excessCredit.status,400,JSON.stringify(excessCredit.body));
  assert.equal(await Payment.countDocuments({companyId:company}),creditPaymentsBefore);
  assert.equal((await Shop.findById(a)).currentBalance,creditShopBefore);

  // Company-level write locking makes concurrent full payments produce one receipt.
  const raceFixture = await request('POST','/invoices',{shopId:b,items:items(1)});
  assert.equal(raceFixture.status,201,JSON.stringify(raceFixture.body));
  const raceId = raceFixture.body.invoice._id;
  const raceDue = Number(raceFixture.body.invoice.balanceDue);
  const raceResults = await Promise.all([
    request('POST','/payments',{invoiceId:raceId,amount:raceDue,mode:'Cash'}),
    request('POST','/payments',{invoiceId:raceId,amount:raceDue,mode:'Cash'}),
  ]);
  assert.deepEqual(raceResults.map(r=>r.status).sort(),[201,400].sort());
  assert.equal(await Payment.countDocuments({companyId:company,invoiceId:raceId}),1);
  assert.equal((await Invoice.findById(raceId)).balanceDue,0);

  // Role decisions are enforced by the API, not just hidden in the UI.
  const second = await request('POST','/invoices',{shopId:a,items:items(1)});
  assert.equal(second.status,201,JSON.stringify(second.body));
  const secondId = second.body.invoice._id;
  const hardDelete = await request('DELETE',`/invoices/${secondId}`,{});
  assert.equal(hardDelete.status,405);
  assert.ok(await Invoice.findById(secondId));
  const paidCancel = await request('PATCH',`/invoices/${invoiceId}/cancel`,{});
  assert.equal(paidCancel.status,409);
  assert.notEqual((await Invoice.findById(invoiceId)).status,'CANCELLED');
  for (const role of ['staff','accountant','salesman','manager']) {
    const testUser = id();
    await User.collection.insertOne({_id:testUser,companyId:company,role,name:'Role test',password:'unused',isActive:true});
    const roleHeaders = {...headers,authorization:'Bearer '+jwt.sign({userId:testUser},process.env.JWT_SECRET)};
    // An invalid payload should reach validation only for an allowed role.
    const inventoryAllowed = ['manager','staff'].includes(role);
    const payAllowed = ['manager','staff','accountant'].includes(role);
    for (const [method,path,payload] of [
      ['POST','/products',{}], ['PUT',`/products/${product}`,{name:'Permission test'}],
      ['POST','/stock/adjust',{}], ['POST','/stock-inward',{}],
      ['POST','/masters/products',{}], ['DELETE',`/masters/products/${product}`,{}],
    ]) {
      if (method === 'PUT' && inventoryAllowed) continue;
      if (method === 'DELETE' && inventoryAllowed) continue;
      const check = await request(method,path,payload,roleHeaders);
      if (!inventoryAllowed) assert.equal(check.status,403,`${role} ${path}: ${JSON.stringify(check.body)}`);
      else assert.notEqual(check.status,403,`${role} ${path}`);
    }
    for (const [method,path,payload] of [
      ['POST','/payments',{}], ['POST','/payments/bulk-settle',{}],
      ['POST',`/credit/${a}/receive-payment`,{}], ['POST','/reports/settle',{}],
      ['POST',`/invoices/${invoiceId}/payments`,{}], ['PATCH',`/invoices/${invoiceId}`,{status:'PAID'}],
    ]) {
      if (path.endsWith('/payments') && path.startsWith('/invoices/') && payAllowed) continue;
      if (method === 'PATCH' && payAllowed) continue;
      const check = await request(method,path,payload,roleHeaders);
      if (!payAllowed) assert.equal(check.status,403,`${role} ${path}: ${JSON.stringify(check.body)}`);
      else assert.notEqual(check.status,403,`${role} ${path}`);
    }
    const update = await request('PUT',`/companies/${company}`,{tradeName:'Updated'},roleHeaders);
    assert.equal(update.status,role === 'manager' ? 200 : 403,`${role}: ${JSON.stringify(update.body)}`);
    const bypass = await request('PATCH',`/invoices/${secondId}`,{status:'CANCELLED'},roleHeaders);
    assert.equal(bypass.status,409);
    const cancel = await request('PATCH',`/invoices/${secondId}/cancel`,{},roleHeaders);
    assert.equal(cancel.status,role === 'manager' ? 200 : 403,`${role}: ${JSON.stringify(cancel.body)}`);
    if (role !== 'manager') assert.notEqual((await Invoice.findById(secondId)).status,'CANCELLED');
  }
  assert.equal((await Invoice.findById(secondId)).status,'CANCELLED');
  const cancelledPayment = await request('POST','/payments',{invoiceId:secondId,amount:0.01,mode:'Cash'});
  assert.equal(cancelledPayment.status,409);
  const cancelledBulk = await request('POST','/payments/bulk-settle',{settlements:[{invoiceId:secondId,amount:0.01,mode:'Cash'}]});
  assert.equal(cancelledBulk.status,409);
  const cancelledSettlement = await request('POST','/reports/settle',{settlements:[{invoiceId:secondId,cash:0}]});
  assert.equal(cancelledSettlement.status,409);
  assert.equal((await Invoice.findById(secondId)).status,'CANCELLED');
  const reopen = await request('PATCH',`/invoices/${secondId}`,{status:'PAID'});
  assert.equal(reopen.status,409);
  // A historic missing product must abort cancellation rather than silently
  // restore only part of an invoice's stock.
  const missing = id();
  await Product.create({_id:missing,companyId:company,name:'Historic',sku:'HIST',hsnCode:'0902',rate:100,gstRate:5,stockQty:5});
  const third = await request('POST','/invoices',{shopId:a,items:[{productId:product,looseUnits:1},{productId:missing,looseUnits:1}]});
  assert.equal(third.status,201,JSON.stringify(third.body));
  await Product.collection.deleteOne({_id:missing}); // simulate existing orphan; disposable database only
  const stockBefore = (await Product.findById(product)).stockQty;
  const historyBefore = (await StockLedger.find({companyId:company,productId:product})).length;
  const failedCancel = await request('PATCH',`/invoices/${third.body.invoice._id}/cancel`,{});
  assert.equal(failedCancel.status,409);
  assert.equal((await Product.findById(product)).stockQty,stockBefore);
  assert.equal((await StockLedger.find({companyId:company,productId:product})).length,historyBefore);
  assert.notEqual((await Invoice.findById(third.body.invoice._id)).status,'CANCELLED');
  const legacyProduct = id();
  await Product.create({_id:legacyProduct,companyId:company,name:'Archive alias',sku:'ARCHIVE',hsnCode:'0902',rate:100,gstRate:5,stockQty:1});
  const aliasArchive = await request('DELETE',`/masters/products/${legacyProduct}`,{});
  assert.equal(aliasArchive.status,200,JSON.stringify(aliasArchive.body));
  assert.equal((await Product.findById(legacyProduct)).isActive,false);
  const archive = await request('DELETE',`/products/${product}`,{});
  assert.equal(archive.status,200,JSON.stringify(archive.body));
  assert.equal((await Product.findById(product)).isActive,false);
  assert.ok((await StockLedger.find({companyId:company,productId:product})).length > 0);
  assert.ok(await Invoice.findById(invoiceId));
});
