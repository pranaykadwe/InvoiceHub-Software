// Synthetic distributor records only. Never import, copy or truncate business data.
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import Company from '../models/Company.js';
import User from '../models/User.js';
import Shop from '../models/Shop.js';
import Salesman from '../models/Salesman.js';
import Beat from '../models/Beat.js';
import Vehicle from '../models/Vehicle.js';
import Principal from '../models/Principal.js';
import Product from '../models/Product.js';
import SalesOrder from '../models/SalesOrder.js';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import StockInward from '../models/StockInward.js';
import StockLedger from '../models/StockLedger.js';
import PlanPayment, { plans } from '../models/PlanPayment.js';
import { InvoiceUsage, usageKey } from '../services/billing.js';
import { calculateInvoiceTotals, round2 } from '../utils/gstCalculator.js';
import { readFile } from 'node:fs/promises';

const catalogue = [
  ['Assam tea 250 g', 12, 105, 5, '0902'], ['Filter coffee 200 g', 12, 145, 5, '0901'],
  ['Elaichi tea 100 g', 24, 54, 5, '0902'], ['Green tea 100 g', 16, 93, 5, '0902'],
  ['Toor dal 1 kg', 10, 112, 5, '0713'], ['Chana dal 500 g', 20, 55, 5, '0713'],
  ['Rice flour 1 kg', 10, 59, 5, '1102'], ['Atta 2 kg', 8, 86, 5, '1101'],
  ['Turmeric 100 g', 24, 32, 5, '0910'], ['Cumin 100 g', 24, 52, 5, '0909'],
  ['Coriander 200 g', 12, 48, 5, '0909'], ['Black pepper 50 g', 24, 65, 5, '0904'],
];
const shops = ['Blue Kite Mart', 'Mango Tree Stores', 'Kaveri Pantry', 'Hilltop Grocers',
  'Corner Basket', 'Cedar Foods', 'Amber Supermarket', 'The Grain Stop',
  'Sunrise Kirana', 'Lakeview Stores', 'Green Lane Market', 'Starling Retail'];

async function fixtures(now, accounts) {
  const groups = new Map();
  const daysAgo = n => new Date(now.getTime() - n * 86400000);
  function add(Model, fields, date = daysAgo(180)) {
    const name = Model.collection.name;
    const doc = new Model({ ...fields, createdAt: date, updatedAt: date, __v: 0 });
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(doc);
    return doc;
  }
  const names = ['Sunrise Distributors', 'Konkan Provisions', 'Sahyadri Foods', 'Riverbend Traders'];
  for (const [index, account] of accounts.entries()) {
    const name = names[index];
    const prefix = ['DP', 'KP', 'SF', 'RT'][index];
    const company = add(Company, {
      name, tradeName: name, legalName: name, invoicePrefix: prefix,
      address: '12 Market Road', city: ['Pune','Mumbai','Nagpur','Nashik'][index],
      stateCode: '27', stateName: 'Maharashtra', email: account.email,
      copyLabel: 'INVOICE COPY', invoiceFooterNote: 'No payment is due.',
    }, daysAgo(182));
    const companyId = company._id;
    const viewer = add(User, { name: ['Workspace Administrator','Dev Rao','Asha Roy','Jay Patil'][index],
      email: account.email, role: 'admin', password: await bcrypt.hash(account.password, 12),
      companyId, companies: [companyId] });
    const plan = account.plan;
    const id = (kind, n) => prefix + '-' + kind + '-' + String(n).padStart(3, '0');
    const record = (Model, fields, date) => add(Model, { companyId, ...fields }, date);
    for (let month = 0; plan !== 'Inactive' && month < 3; month++) {
      const startsAt = daysAgo(3 + month * 30);
      record(PlanPayment, { _id: id('sample', month), plan, status: 'paid',
        amountPaise: plans[plan].monthlyPrice * 100, checkoutUrl: 'https://example.invalid/demo',
        receipt: id('DEMO', 3 - month), paidAt: startsAt, startsAt, endsAt: daysAgo(month ? month * 30 - 27 : -90) }, startsAt);
    }
    const routes = ['Central Market', 'Station Road', 'West Park'].map((name, i) => {
      const van = record(Vehicle, { code: id('V', i+1), vehicleNumber: 'VAN ' + (i+1),
        vehicleType: 'Van', driverName: ['Aman', 'Tara', 'Samir'][i], capacityCases: 80 });
      const rep = record(Salesman, { name: ['Riya', 'Kabir', 'Mira'][i], employeeCode: id('S', i+1),
        assignedVehicleId: van._id });
      const beat = record(Beat, { name, areaCode: id('B', i+1), deliveryDay: 'Daily',
        assignedSalesmanId: rep._id, assignedVehicleId: van._id });
      rep.assignedBeatId = beat._id;
      return { beatId: beat._id, vehicleId: van._id, salesmanId: rep._id };
    });
    const outlets = shops.slice(0, [12, 6, 12, 4][index]).map((name, i) => record(Shop, {
      ...routes[i % 3], name: index ? name + ' West' : name, partyCode: id('SH', i+1),
      address: (10+i) + ' Example Road', city: i === 5 ? 'Surat' : company.city,
      stateCode: i === 5 ? '24' : '27', stateName: i === 5 ? 'Gujarat' : 'Maharashtra',
      isTrusted: true, creditLimit: 60000, paymentTerms: '14 days',
    }));
    const suppliers = ['Cloud Hills Tea', 'Golden Field Grains', 'Red Leaf Spices'].map((name, i) =>
      record(Principal, { name, code: id('P', i+1), nextInvoiceNo: 101 }));
    const products = catalogue.map(([name, unitsPerCase, rate, gstRate, hsnCode], i) =>
      record(Product, { name, unitsPerCase, rate, gstRate, hsnCode, sku: id('SKU', i+1),
        principalId: suppliers[Math.floor(i / 4)]._id, purchaseRate: round2(rate * 0.8),
        mrp: Math.ceil(rate * 1.25), stockQty: 0, stockTracked: true, minStockLevel: unitsPerCase * 8 }));
    const productMap = new Map(products.map(p => [String(p._id), p]));
    function move(item, doc, inbound) {
      const p = productMap.get(String(item.productId));
      const quantityChange = (inbound ? 1 : -1) * item.totalUnits;
      p.stockQty += quantityChange;
      if (p.stockQty < 0) throw new Error('Insufficient demo inventory');
      const date = inbound ? doc.inwardDate : doc.invoiceDate;
      record(StockLedger, { productId: p._id, type: inbound ? 'INWARD' : 'OUTWARD',
        quantity: item.totalUnits, quantityChange, cases: item.cases, looseUnits: item.looseUnits,
        balanceAfter: p.stockQty, unitCost: p.purchaseRate, referenceType: inbound ? 'PURCHASE' : 'INVOICE',
        referenceId: doc._id, referenceNumber: inbound ? doc.inwardNumber : doc.invoiceNumber,
        supplierName: inbound ? doc.supplierName : '', date }, date);
    }
    function receive(supplier, n, date, cases) {
      const items = products.filter(p => p.principalId.equals(supplier._id)).map(p => {
        const totalUnits = cases * p.unitsPerCase;
        const taxableValue = round2(p.purchaseRate * totalUnits);
        const taxAmount = round2(taxableValue * p.gstRate / 100);
        return { productId: p._id, productName: p.name, sku: p.sku, hsnCode: p.hsnCode,
          unitsPerCase: p.unitsPerCase, cases, billedUnits: totalUnits, totalUnits, purchaseRate: p.purchaseRate,
          gstRate: p.gstRate, taxableValue, taxAmount, lineTotal: round2(taxableValue + taxAmount) };
      });
      const sum = key => round2(items.reduce((s, item) => s + item[key], 0));
      const delivery = record(StockInward, { inwardNumber: id('GR', n), inwardDate: date,
        supplierName: supplier.name, principalId: supplier._id, supplierInvoiceNumber: id('PO', n),
        items, totalItems: items.length, totalCases: sum('cases'), totalUnits: sum('totalUnits'),
        subtotal: sum('taxableValue'), totalTax: sum('taxAmount'), totalAmount: sum('lineTotal'),
        createdBy: viewer._id, enteredByName: viewer.name }, date);
      items.forEach(item => move(item, delivery, true));
    }
    suppliers.forEach((s, i) => receive(s, i+1, daysAgo(179), 65));
    const usage = new Map();
    const count = [84, 32, 120, 12][index];
    const ages = Array.from({length: count}, (_, j) => j < 7 ? 0 : j < 30 ? Math.ceil((j-6)/2) :
      13 + Math.floor((j-30) * 155 / Math.max(1, count - 30))).reverse();
    ages.forEach((age, i) => {
      if (i === count - 7) suppliers.forEach((s, k) => receive(s, k+4, daysAgo(0.08), 8));
      const date = new Date(daysAgo(age).getTime() - (count-i) * 60000);
      const k = (i * 5 + Math.floor(i/12)) % outlets.length;
      const shop = outlets[k];
      const supplier = suppliers[i % 3];
      const rawItems = [0, 1].map(offset => ({
        productId: products[(i % 3)*4 + (i+offset)%4]._id, cases: 1 + ((i+offset)%2),
        looseUnits: (i+offset)%3,
      }));
      const bill = calculateInvoiceTotals({ companyStateCode: company.stateCode,
        shopStateCode: shop.stateCode, rawItems, productMap });
      const orderFields = { shopId: shop._id, ...routes[k % 3], principalId: supplier._id,
        items: bill.items.map(line => ({ ...line, lineTotal: line.totalAmount })),
        subtotal: bill.subtotal, taxAmount: bill.totalTax, totalAmount: bill.grandTotal };
      const order = record(SalesOrder, { ...orderFields, orderNumber: id('SO', i+1), orderDate: date, status: 'CONVERTED' }, date);
      if (i >= count-4) record(SalesOrder, { ...orderFields, orderNumber: id('SO', i+5),
        orderDate: date, status: i === count-1 ? 'APPROVED' : 'PENDING' }, date);
      const amountPaid = (i % 5 < 3 || age > 65) ? bill.grandTotal : i % 5 === 3 ? Math.floor(bill.grandTotal * 0.6) : 0;
      const balanceDue = bill.grandTotal - amountPaid;
      const status = !balanceDue ? 'PAID' : age > 14 ? 'OVERDUE' : amountPaid ? 'PARTIAL' : 'UNPAID';
      const invoice = record(Invoice, { ...orderFields, ...bill, salesOrderId: order._id,
        invoiceNumber: id('INV', i+101), invoiceDate: date, dueDate: new Date(+date + 14*86400000),
        shopName: shop.name, shopStateCode: shop.stateCode, shopAddress: shop.address + ', ' + shop.city,
        amountPaid, balanceDue, status, settledAt: !balanceDue ? date : null,
        createdBy: viewer._id, creatorName: viewer.name,
        activities: [{ action: 'Invoice created', actorName: viewer.name, timestamp: date },
          ...(amountPaid ? [{ action: 'Payment received', actorName: viewer.name, timestamp: date }] : [])] }, date);
      order.convertedInvoiceId = invoice._id;
      shop.currentBalance += balanceDue;
      supplier.nextInvoiceNo++;
      bill.items.forEach(item => move(item, invoice, false));
      if (amountPaid) record(Payment, { receiptNumber: id('RC', i+1), paymentDate: date,
        shopId: shop._id, invoiceId: invoice._id, amount: amountPaid, mode: ['Cash','UPI','Bank','Cheque'][i % 4],
        referenceNumber: id('REF', i+1), recordedBy: viewer._id }, date);
      const { id: key, day } = usageKey(companyId, date);
      if (!usage.has(key)) usage.set(key, { _id: key, total: 0, days: {} });
      const entry = usage.get(key);
      entry.total++;
      entry.days[day] = (entry.days[day] || 0) + 1;
    });
    company.nextInvoiceSeq = 101 + count;
    usage.forEach(entry => add(InvoiceUsage, entry));
  }
  for (const documents of groups.values()) for (const doc of documents) {
    await doc.validate();
  }
  return groups;
}

export function makeDemoCredentials() {
  const key = () => randomBytes(18).toString('base64url');
  const accounts = ['Growth', 'Starter', 'Scale', 'Inactive'].map(plan => ({
    plan, email: plan === 'Growth' ? 'admin@sunrise.example' : plan.toLowerCase() + '@invoicehub.example', password: key(), recoveryKey: key(),
  }));
  const invites = Array.from({ length: 12 }, (_, i) => ({
    plan: ['Starter', 'Growth', 'Scale'][i % 3], code: key(),
  }));
  return { accounts, invites };
}

export async function installDemo(client, password, credentials, now = new Date()) {
  if (!/^[a-f0-9]{64}$/i.test(password || '')) throw new Error('Expected a fresh 32-byte hex secret');
  const groups = await fixtures(now, credentials.accounts);
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const hmac = label => createHmac('sha256', salted).update(label).digest();
  const stored = createHash('sha256').update(hmac('Client Key')).digest('base64');
  const verifier = 'SCRAM-SHA-256$4096:' + salt.toString('base64') + '$' + stored + ':' + hmac('Server Key').toString('base64');
  const run = (sql, args) => client.query(sql, args);
  const read = path => readFile(new URL('../../../supabase/' + path, import.meta.url), 'utf8');
  const ddl = await Promise.all(['202612120001_invoicehub', '202612120002_invoice_allowance',
    '202612120003_stock_inward_reversal'].map(file => read('migrations/' + file + '.sql')));
  const role = (await read('ops/runtime-role.sql')).replace(/^BEGIN;|^COMMIT;|^GRANT SELECT ON invoicehub\.schema_migrations .*$/gm, '');
  const auth = await read('ops/demo-access.sql');
  const hash = value => createHash('sha256').update(value).digest('hex');
  const counts = {};
  await run('BEGIN');
  try {
    await run("SET LOCAL lock_timeout = '3s'");
    // Only namespaced DDL, never SELECT business records. CREATE aborts if another
    // installation exists. No automatic migration, reset or seeding at runtime.
    for (const sql of [...ddl, role]) await run(sql.replaceAll('invoicehub', 'invoicehub_demo'));
    await run("ALTER ROLE invoicehub_demo_api PASSWORD '" + verifier + "'");
    await run(auth);
    for (const [name, docs] of groups) {
      if (!/^[a-z]+$/.test(name)) throw new Error('Invalid table');
      const table = 'invoicehub_demo.' + name;
      const values = docs.map(doc => doc.toObject({ flattenMaps: true }));
      const result = await run('INSERT INTO ' + table + ' SELECT * FROM jsonb_populate_recordset(NULL::' + table + ', $1)', [JSON.stringify(values)]);
      if (result.rowCount !== values.length) throw new Error('Incomplete fixtures');
      counts[name] = result.rowCount;
    }
    for (const [i, user] of groups.get('users').entries()) {
      await run('INSERT INTO invoicehub_demo.access_keys(user_id, hash) VALUES ($1,$2)',
        [String(user._id), hash(credentials.accounts[i].recoveryKey)]);
    }
    for (const { plan, code } of credentials.invites) {
      await run('INSERT INTO invoicehub_demo.invitations(hash, plan) VALUES ($1,$2)', [hash(code), plan]);
    }
    const check = await run("SELECT has_schema_privilege('invoicehub_demo_api','invoicehub','USAGE') AS exposed");
    if (check.rows[0].exposed) throw new Error('Demo login has access to business schema');
    await run('COMMIT');
    return counts;
  } catch (error) {
    await run('ROLLBACK');
    throw error;
  }
}
