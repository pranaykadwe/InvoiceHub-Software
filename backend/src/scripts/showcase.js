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
import { viewerEmail } from '../config/hosting.js';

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

async function fixtures(now) {
  const groups = new Map();
  const daysAgo = n => new Date(now.getTime() - n * 86400000);
  function add(Model, fields, date = daysAgo(180)) {
    const name = Model.collection.name;
    const doc = new Model({ ...fields, createdAt: date, updatedAt: date, __v: 0 });
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(doc);
    return doc;
  }
  const companies = ['Deccan Pantry', 'Konkan Provisions'].map((name, i) => add(Company, {
    name: name + ' (Demo)', tradeName: name, legalName: name + ' • Sample business',
    address: '12 Sample Market', city: i ? 'Mumbai' : 'Pune', stateCode: '27', stateName: 'Maharashtra',
    email: 'office' + i + '@invoicehub.example', invoicePrefix: i ? 'KP' : 'DP',
    invoiceHeaderNote: 'DEMO • Sample invoice', copyLabel: 'DEMO COPY',
    invoiceFooterNote: 'Fictional records for demonstration only. No payment is due.',
  }, daysAgo(182 - i)));
  const viewer = add(User, { name: 'Demo Viewer', email: viewerEmail, role: 'admin',
    password: bcrypt.hashSync(randomBytes(32).toString('hex'), 10),
    companyId: companies[0]._id, companies: companies.map(c => c._id) });
  companies.forEach((company, index) => {
    const companyId = company._id;
    const prefix = company.invoicePrefix;
    const plan = index ? 'Starter' : 'Growth';
    const id = (kind, n) => prefix + '-' + kind + '-' + String(n).padStart(3, '0');
    const record = (Model, fields, date) => add(Model, { companyId, ...fields }, date);
    for (let month = 0; month < 3; month++) {
      const startsAt = daysAgo(3 + month * 30);
      record(PlanPayment, { _id: id('sample', month), plan, status: 'paid',
        amountPaise: plans[plan].monthlyPrice * 100, checkoutUrl: 'https://example.invalid/demo',
        receipt: id('DEMO', 3 - month), paidAt: startsAt, startsAt, endsAt: daysAgo(month * 30 - 27) }, startsAt);
    }
    const routes = ['Central Market', 'Station Road', 'West Park'].map((name, i) => {
      const van = record(Vehicle, { code: id('V', i+1), vehicleNumber: 'DEMO VAN ' + (i+1),
        vehicleType: 'Van', driverName: ['Aman', 'Tara', 'Samir'][i], capacityCases: 80 });
      const rep = record(Salesman, { name: ['Riya', 'Kabir', 'Mira'][i], employeeCode: id('S', i+1),
        assignedVehicleId: van._id });
      const beat = record(Beat, { name, areaCode: id('B', i+1), deliveryDay: 'Daily',
        assignedSalesmanId: rep._id, assignedVehicleId: van._id });
      rep.assignedBeatId = beat._id;
      return { beatId: beat._id, vehicleId: van._id, salesmanId: rep._id };
    });
    const outlets = shops.slice(0, index ? 6 : 12).map((name, i) => record(Shop, {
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
    suppliers.forEach((s, i) => receive(s, i+1, daysAgo(179), 55));
    const usage = new Map();
    const count = index ? 32 : 84;
    const ages = Array.from({length: count}, (_, j) => j < 7 ? 0 : j < 30 ? Math.ceil((j-6)/2) :
      13 + Math.floor((j-30) * 155 / 54)).reverse();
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
        referenceNumber: id('SAMPLE', i+1), recordedBy: viewer._id }, date);
      const { id: key, day } = usageKey(companyId, date);
      if (!usage.has(key)) usage.set(key, { _id: key, total: 0, days: {} });
      const entry = usage.get(key);
      entry.total++;
      entry.days[day] = (entry.days[day] || 0) + 1;
    });
    company.nextInvoiceSeq = 101 + count;
    usage.forEach(entry => add(InvoiceUsage, entry));
  });
  for (const documents of groups.values()) for (const doc of documents) {
    await doc.validate();
  }
  return groups;
}

// Run on one pinned owner connection. Fail on any pre-existing role or schema.
// The login receives SELECT only on fixture tables, never on the source tables.
export async function installShowcase(client, password, now = new Date()) {
  if (!/^[a-f0-9]{64}$/i.test(password || '')) throw new Error('Expected a fresh 32-byte hex secret');
  const groups = await fixtures(now);
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const hmac = label => createHmac('sha256', salted).update(label).digest();
  const stored = createHash('sha256').update(hmac('Client Key')).digest('base64');
  const verifier = 'SCRAM-SHA-256$4096:' + salt.toString('base64') + '$' + stored + ':' + hmac('Server Key').toString('base64');
  const run = (sql, args) => client.query(sql, args);
  await run('BEGIN');
  try {
    await run("SET LOCAL lock_timeout = '3s'");
    await run('CREATE SCHEMA invoicehub_showcase');
    await run('REVOKE ALL ON SCHEMA invoicehub_showcase FROM PUBLIC, anon, authenticated, service_role');
    await run('CREATE ROLE invoicehub_showcase LOGIN NOINHERIT NOCREATEDB NOCREATEROLE');
    await run("ALTER ROLE invoicehub_showcase PASSWORD '" + verifier + "'");
    await run('ALTER ROLE invoicehub_showcase SET default_transaction_read_only = on');
    await run('GRANT USAGE ON SCHEMA invoicehub_showcase TO invoicehub_showcase');
    const counts = {};
    for (const [name, docs] of groups) {
      if (!/^[a-z]+$/.test(name)) throw new Error('Invalid table');
      const table = 'invoicehub_showcase.' + name;
      await run('CREATE TABLE ' + table + ' (LIKE invoicehub.' + name + ' INCLUDING CONSTRAINTS INCLUDING INDEXES)');
      await run('REVOKE ALL ON TABLE ' + table + ' FROM PUBLIC, anon, authenticated, service_role');
      const values = docs.map(doc => doc.toObject({ flattenMaps: true }));
      const result = await run('INSERT INTO ' + table + ' SELECT * FROM jsonb_populate_recordset(NULL::' + table + ', $1)', [JSON.stringify(values)]);
      if (result.rowCount !== values.length) throw new Error('Incomplete fixtures');
      counts[name] = result.rowCount;
      await run('ALTER TABLE ' + table + ' ENABLE ROW LEVEL SECURITY');
      await run('GRANT SELECT ON ' + table + ' TO invoicehub_showcase');
      await run('CREATE POLICY sample_reader ON ' + table + ' FOR SELECT TO invoicehub_showcase USING (true)');
    }
    const check = await run("SELECT has_schema_privilege('invoicehub_showcase','invoicehub','USAGE') AS exposed");
    if (check.rows[0].exposed) throw new Error('Reader has access to business schema');
    await run('COMMIT');
    return counts;
  } catch (error) {
    await run('ROLLBACK');
    throw error;
  }
}
