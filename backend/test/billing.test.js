import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import mongoose from 'mongoose';
import { localPostgres } from './localPostgres.js';
import PlanPayment, { plans } from '../src/models/PlanPayment.js';
import { billingOverview, InvoiceUsage, releaseInvoice, requireActivePlan, reserveInvoice, usageKey } from '../src/services/billing.js';
import { applyPaymentEvent, verifyWebhook } from '../src/routes/billing.js';
import { createInvoiceAtomic } from '../src/services/invoiceService.js';
import Company from '../src/models/Company.js';
import Shop from '../src/models/Shop.js';
import Product from '../src/models/Product.js';

let stop;
const now = new Date('2026-12-11T06:00:00Z');
const start = new Date('2026-12-01T00:00:00+05:30');
const end = new Date('2027-01-01T00:00:00+05:30');
const objectId = () => new mongoose.Types.ObjectId();
const quote = async (companyId, overrides = {}) => {
  if (!await Company.exists({ _id:companyId })) await Company.create({ _id:companyId, name:'Fixture', stateName:'Maharashtra', stateCode:'27' });
  return PlanPayment.create({
    _id:'plink_' + objectId(),companyId,plan:'Starter',amountPaise:79900,
    startsAt:start,endsAt:end,checkoutUrl:'https://example.invalid/checkout',...overrides,
  });
};
before(async () => { stop = await localPostgres(); });
after(async () => { await stop?.(); });

test('pending, scheduled and expired payments cannot grant access to this or another company', async () => {
  const company = objectId();
  await quote(company);
  await quote(company, { status: 'paid', endsAt: now });
  await quote(company, { status: 'paid', startsAt: new Date(now.getTime() + 1) });
  await quote(objectId(), { status: 'paid' });
  await assert.rejects(requireActivePlan(company, now), { billingCode: 'PLAN_REQUIRED' });
  const publicView = await billingOverview(company, false, now);
  assert.equal(publicView.plan, null);
  assert.deepEqual(publicView.quotes, []);
  assert.deepEqual(publicView.payments, []);
  assert.equal((await billingOverview(company, true, now)).quotes.length, 1);
});

test('only a full, matching captured payment activates the registered term, including on duplicate delivery', async () => {
  const company = objectId();
  const q = await quote(company);
  const link = { id: q._id, currency: 'INR', status: 'paid', amount: 79900, amount_paid: 79900 };
  const payment = { id: 'pay_Example', currency: 'INR', amount: 79900, status: 'captured', created_at: now.getTime() / 1000 };
  const event = { event: 'payment_link.paid', payload: { payment_link: { entity: link }, payment: { entity: payment } } };
  const body = Buffer.from(JSON.stringify(event));
  const signature = createHmac('sha256', 'local-test').update(body).digest('hex');
  assert.ok(verifyWebhook(body, signature, 'local-test'));
  assert.equal(verifyWebhook(Buffer.from('different body'), signature, 'local-test'), false);
  payment.status = 'authorized';
  await applyPaymentEvent(event);
  await assert.rejects(requireActivePlan(company, now), { billingCode: 'PLAN_REQUIRED' });
  payment.status = 'captured';
  payment.amount = link.amount = link.amount_paid = 1;
  await applyPaymentEvent(event);
  await assert.rejects(requireActivePlan(company, now), { billingCode: 'PLAN_REQUIRED' });
  payment.amount = link.amount = link.amount_paid = 79900;
  await applyPaymentEvent(event);
  await applyPaymentEvent(event);
  const view = await billingOverview(company, true, now);
  assert.deepEqual(view.plan, plans.Starter);
  assert.equal(view.quotes.length, 0);
  assert.equal(view.payments.length, 1);
});

test('all three tiers enforce both caps even for simultaneous requests and retain usage on upgrades', async () => {
  for (const plan of Object.values(plans)) {
    const company = objectId();
    await quote(company, { plan: plan.name, status: 'paid' });
    const { id, day } = usageKey(company, now);
    await InvoiceUsage.create({ _id: id, total: plan.daily - 1, days: { [day]: plan.daily - 1 } });
    const batch = await Promise.allSettled(Array.from({ length: 8 }, () => reserveInvoice(company, now)));
    assert.equal(batch.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(batch.filter(x => x.reason?.billingCode === 'PLAN_DAY_LIMIT').length, 7);
    await releaseInvoice(batch.find(x => x.status === 'fulfilled').value);
    assert.equal((await billingOverview(company, false, now)).usage.today, plan.daily - 1);
    await InvoiceUsage.updateOne({ _id: id }, { $set: { total: plan.monthly } });
    await assert.rejects(reserveInvoice(company, now), { billingCode: 'PLAN_MONTH_LIMIT' });
    if (plan.name === 'Starter') {
      await quote(company, { plan: 'Growth', status: 'paid', startsAt: now });
      await reserveInvoice(company, now);
      assert.equal((await billingOverview(company, false, now)).usage.month, plan.monthly + 1);
    }
  }
});

test('the calendar resets on India midnight and a failed stock check releases its slot', async () => {
  const company = objectId();
  assert.deepEqual(usageKey(company, new Date('2026-12-31T18:29:59Z')), { id: company + '/2026-12', day: '31' });
  assert.deepEqual(usageKey(company, new Date('2026-12-31T18:30:00Z')), { id: company + '/2027-01', day: '01' });
  const shop = objectId(), product = objectId();
  await Company.create({ _id: company, name: 'Fixture', stateName: 'Maharashtra', stateCode: '27' });
  await Shop.create({ _id: shop, companyId: company, name: 'Shop', stateName: 'Maharashtra', stateCode: '27' });
  await Product.create({ _id: product, companyId: company, name: 'Tea', hsnCode:'0902', sku:'TEST', rate: 1, stockQty: 0 });
  await quote(company, { status: 'paid', startsAt: new Date(Date.now() - 86400000), endsAt: new Date(Date.now() + 86400000) });
  await assert.rejects(createInvoiceAtomic({ companyId: company, shopId: shop, items: [{ productId: product, looseUnits: 1 }] }), /Insufficient stock/);
  assert.deepEqual((await billingOverview(company, false)).usage, { today: 0, month: 0 });
});

test('a signed provider callback unlocks real invoice issuance through the HTTP API', async t => {
  const { randomBytes } = await import('node:crypto');
  const jwt = (await import('jsonwebtoken')).default;
  const User = (await import('../src/models/User.js')).default;
  process.env.VERCEL = '1';
  process.env.AUTO_SEED_FALLBACK = 'false';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.RAZORPAY_WEBHOOK_SECRET = randomBytes(32).toString('hex');
  const { default: app } = await import('../src/server.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const company = objectId(), user = objectId(), shop = objectId(), product = objectId();
  await Company.create({ _id: company, name: 'Billing test', stateName: 'Maharashtra', stateCode: '27', nextInvoiceSeq: 11 });
  await User.collection.insertOne({ _id: user, companyId: company, role: 'admin', name: 'Test admin', password:'unused-test-value', isActive: true });
  await Shop.create({ _id: shop, companyId: company, name: 'Shop', stateName: 'Maharashtra', stateCode: '27' });
  await Product.create({ _id: product, companyId: company, name: 'Tea', sku:'TEST', hsnCode: '0902', rate: 100, gstRate: 5, stockQty: 8 });
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + jwt.sign({ userId: user }, process.env.JWT_SECRET) };
  const issue = () => fetch(base + '/invoices', { method: 'POST', headers, body: JSON.stringify({
    shopId: shop, items: [{ productId: product, looseUnits: 1 }], invoiceDate: '2020-03-01',
  }) });
  assert.equal((await issue()).status, 402);
  const q = await quote(company, { startsAt: new Date(Date.now() - 86400000), endsAt: new Date(Date.now() + 86400000) });
  const body = JSON.stringify({ event: 'payment_link.paid', payload: {
    payment_link: { entity: { id: q._id, status: 'paid', currency: 'INR', amount: 79900, amount_paid: 79900 } },
    payment: { entity: { id: 'pay_http_test', status: 'captured', currency: 'INR', amount: 79900, created_at: Math.floor(Date.now() / 1000) } },
  } });
  const deliver = signature => fetch(base + '/billing/webhook', { method: 'POST', body, headers: {
    'content-type': 'application/json', 'x-razorpay-signature': signature,
  } });
  assert.equal((await deliver('invalid')).status, 400);
  assert.equal((await issue()).status, 402);
  const signature = createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');
  assert.equal((await deliver(signature)).status, 200);
  assert.equal((await deliver(signature)).status, 200);
  const invoice = await issue();
  assert.equal(invoice.status, 201, await invoice.text());
  const profile = await (await fetch(base + '/billing', { headers })).json();
  assert.equal(profile.plan.name, 'Starter');
  assert.equal(profile.payments.length, 1);
  assert.deepEqual(profile.usage, { today: 1, month: 1 });
  assert.equal((await Product.findById(product)).stockQty, 7);
});
