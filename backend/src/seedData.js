import Company from './models/Company.js';
import User from './models/User.js';
import Principal from './models/Principal.js';
import Vehicle from './models/Vehicle.js';
import Salesman from './models/Salesman.js';
import Beat from './models/Beat.js';
import Product from './models/Product.js';
import Shop from './models/Shop.js';
import SalesOrder from './models/SalesOrder.js';
import Invoice from './models/Invoice.js';
import Payment from './models/Payment.js';
import StockLedger from './models/StockLedger.js';
import StockInward from './models/StockInward.js';
import { calculateInvoiceTotals, round2 } from './utils/gstCalculator.js';

const monthsAgo = (months, day = 12) => {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(Math.min(day, 28));
  d.setHours(11, 30, 0, 0);
  return d;
};

const daysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(10, 15, 0, 0);
  return d;
};

export const seedDatabase = async ({ clearExisting = true } = {}) => {
  if (clearExisting) {
    await Promise.all([
      StockInward.deleteMany({}),
      StockLedger.deleteMany({}),
      Payment.deleteMany({}),
      Invoice.deleteMany({}),
      SalesOrder.deleteMany({}),
      Shop.deleteMany({}),
      Product.deleteMany({}),
      Beat.deleteMany({}),
      Salesman.deleteMany({}),
      Vehicle.deleteMany({}),
      Principal.deleteMany({}),
      User.deleteMany({}),
      Company.deleteMany({}),
    ]);
  }

  // 1. Create Demo Company (Maharashtra - State Code 27) + Second Company (Karnataka - State Code 29)
  const demoCompany = await Company.create({
    name: 'Demo Company',
    legalName: 'Demo Distribution Enterprises Pvt. Ltd.',
    gstin: '27AABCD1234E1Z5',
    stateCode: '27',
    stateName: 'Maharashtra',
    address: 'Plot 42, MIDC Industrial Estate, Andheri East',
    city: 'Mumbai',
    pincode: '400093',
    phone: '+91 98201 44550',
    email: 'billing@democompany.in',
    invoicePrefix: 'DC',
    nextInvoiceSeq: 1011,
    bankName: 'HDFC Bank Ltd.',
    accountNumber: '50200048291024',
    ifscCode: 'HDFC0000142',
  });

  const apexCompany = await Company.create({
    name: 'Apex FMCG Distributors',
    legalName: 'Apex FMCG & Beverages LLP',
    gstin: '29AABFA8899K1Z2',
    stateCode: '29',
    stateName: 'Karnataka',
    address: 'No. 18, Peenya 2nd Stage, Tumkur Road',
    city: 'Bengaluru',
    pincode: '560058',
    phone: '+91 98450 77123',
    email: 'accounts@apexfmcg.in',
    invoicePrefix: 'APX',
    nextInvoiceSeq: 2003,
    bankName: 'ICICI Bank',
    accountNumber: '004205008911',
    ifscCode: 'ICIC0000042',
  });

  // 2. Demo Admin User with access to both companies
  await User.create({
    name: 'Rajesh Sharma',
    email: 'admin@invoicehub.in',
    password: 'password123',
    role: 'admin',
    companyId: demoCompany._id,
    companies: [demoCompany._id, apexCompany._id],
  });

  // 3. Seed Demo Company Masters
  const principals = await Principal.insertMany([
    {
      companyId: demoCompany._id,
      name: 'Hindustan Consumer Goods Ltd',
      code: 'HCG',
      gstin: '27AAACH1122M1Z8',
      contactPerson: 'Vikram Nair',
      phone: '9820011223',
      email: 'supply@hcg.in',
      address: 'Worli, Mumbai',
    },
    {
      companyId: demoCompany._id,
      name: 'FreshBrew Beverages Pvt Ltd',
      code: 'FBB',
      gstin: '27AAACF9988D1Z1',
      contactPerson: 'Sneha Kulkarni',
      phone: '9819223344',
      email: 'orders@freshbrew.in',
      address: 'Vashi, Navi Mumbai',
    },
    {
      companyId: demoCompany._id,
      name: 'Golden Harvest Foods',
      code: 'GHF',
      gstin: '27AAACG4455P1Z3',
      contactPerson: 'Amit Patel',
      phone: '9821334455',
      email: 'trade@goldenharvest.in',
      address: 'Thane West',
    },
  ]);

  const vehicles = await Vehicle.insertMany([
    {
      companyId: demoCompany._id,
      vehicleNumber: 'MH-02-EQ-4512',
      vehicleType: 'Mini Truck (Tata Ace)',
      driverName: 'Ramesh Yadav',
      driverPhone: '9833011221',
      capacityCases: 160,
      status: 'Active',
    },
    {
      companyId: demoCompany._id,
      vehicleNumber: 'MH-04-JK-8821',
      vehicleType: 'Pickup Van (Bolero)',
      driverName: 'Suresh Pawar',
      driverPhone: '9833044556',
      capacityCases: 220,
      status: 'Active',
    },
  ]);

  const salesmen = await Salesman.insertMany([
    {
      companyId: demoCompany._id,
      name: 'Arjun Deshmukh',
      employeeCode: 'SM-01',
      phone: '9820451100',
      email: 'arjun@democompany.in',
      assignedVehicleId: vehicles[0]._id,
      status: 'Active',
    },
    {
      companyId: demoCompany._id,
      name: 'Karan Malhotra',
      employeeCode: 'SM-02',
      phone: '9820452200',
      email: 'karan@democompany.in',
      assignedVehicleId: vehicles[1]._id,
      status: 'Active',
    },
  ]);

  const beats = await Beat.insertMany([
    {
      companyId: demoCompany._id,
      name: 'Andheri West & Lokhandwala',
      areaCode: 'BT-AND · Andheri West',
      deliveryDay: 'Monday',
      assignedSalesmanId: salesmen[0]._id,
      assignedVehicleId: vehicles[0]._id,
      status: 'Active',
    },
    {
      companyId: demoCompany._id,
      name: 'Bandra & Khar Market',
      areaCode: 'BT-BND · Bandra West',
      deliveryDay: 'Wednesday',
      assignedSalesmanId: salesmen[0]._id,
      assignedVehicleId: vehicles[0]._id,
      status: 'Active',
    },
    {
      companyId: demoCompany._id,
      name: 'Thane & Mulund Corridor',
      areaCode: 'BT-THN · Thane West',
      deliveryDay: 'Friday',
      assignedSalesmanId: salesmen[1]._id,
      assignedVehicleId: vehicles[1]._id,
      status: 'Active',
    },
    {
      companyId: demoCompany._id,
      name: 'Vapi & Surat Highway (Inter-State)',
      areaCode: 'BT-GUJ · Vapi Belt',
      deliveryDay: 'Saturday',
      assignedSalesmanId: salesmen[1]._id,
      assignedVehicleId: vehicles[1]._id,
      status: 'Active',
    },
  ]);

  // Link primary beats back onto salesmen for full bi-directional cross-linking
  await Salesman.updateOne({ _id: salesmen[0]._id }, { $set: { assignedBeatId: beats[0]._id } });
  await Salesman.updateOne({ _id: salesmen[1]._id }, { $set: { assignedBeatId: beats[2]._id } });

  // 4. Products (8 realistic FMCG/Distribution SKUs with HSN, GST%, Units/Case, Stock)
  const products = await Product.insertMany([
    {
      companyId: demoCompany._id,
      name: 'FreshBrew Sparkling Cola 250ml',
      sku: 'FB-COL-250',
      hsnCode: '22021010',
      gstRate: 28,
      unitsPerCase: 24,
      rate: 16.5,
      mrp: 20,
      purchaseRate: 14.0,
      stockQty: 480,
      minStockLevel: 72,
      unit: 'BTL',
      principalId: principals[1]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'FreshBrew Mango Nectar 1L',
      sku: 'FB-MNG-1L',
      hsnCode: '20098990',
      gstRate: 12,
      unitsPerCase: 12,
      rate: 82.0,
      mrp: 110,
      purchaseRate: 71.0,
      stockQty: 264,
      minStockLevel: 48,
      unit: 'PKT',
      principalId: principals[1]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'Golden Harvest Basmati Rice 5kg',
      sku: 'GH-RICE-5K',
      hsnCode: '10063020',
      gstRate: 5,
      unitsPerCase: 6,
      rate: 445.0,
      mrp: 540,
      purchaseRate: 398.0,
      stockQty: 156,
      minStockLevel: 30,
      unit: 'BAG',
      principalId: principals[2]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'Golden Harvest Refined Sunflower Oil 1L',
      sku: 'GH-OIL-1L',
      hsnCode: '15121910',
      gstRate: 5,
      unitsPerCase: 12,
      rate: 128.0,
      mrp: 155,
      purchaseRate: 115.0,
      stockQty: 310,
      minStockLevel: 60,
      unit: 'PCH',
      principalId: principals[2]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'SilkGlow Herbal Bath Soap 125g',
      sku: 'HC-SOAP-125',
      hsnCode: '34011190',
      gstRate: 18,
      unitsPerCase: 48,
      rate: 31.0,
      mrp: 40,
      purchaseRate: 26.5,
      stockQty: 620,
      minStockLevel: 96,
      unit: 'PCS',
      principalId: principals[0]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'SparkClean Liquid Detergent 1L',
      sku: 'HC-DET-1L',
      hsnCode: '34022010',
      gstRate: 18,
      unitsPerCase: 12,
      rate: 142.0,
      mrp: 185,
      purchaseRate: 122.0,
      stockQty: 180,
      minStockLevel: 36,
      unit: 'BTL',
      principalId: principals[0]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'Golden Harvest Masala Oats 400g',
      sku: 'GH-OATS-400',
      hsnCode: '11041200',
      gstRate: 12,
      unitsPerCase: 20,
      rate: 76.0,
      mrp: 99,
      purchaseRate: 65.0,
      stockQty: 34,
      minStockLevel: 40,
      unit: 'PKT',
      principalId: principals[2]._id,
    },
    {
      companyId: demoCompany._id,
      name: 'FreshBrew Classic Mineral Water 1L',
      sku: 'FB-WTR-1L',
      hsnCode: '22011010',
      gstRate: 18,
      unitsPerCase: 12,
      rate: 13.5,
      mrp: 20,
      purchaseRate: 11.0,
      stockQty: 720,
      minStockLevel: 120,
      unit: 'BTL',
      principalId: principals[1]._id,
    },
  ]);

  // Initial Stock Ledger Seed Entries
  await StockLedger.insertMany(
    products.map((p) => ({
      companyId: demoCompany._id,
      productId: p._id,
      type: 'INWARD',
      quantity: p.stockQty,
      quantityChange: p.stockQty,
      cases: Math.floor(p.stockQty / p.unitsPerCase),
      looseUnits: p.stockQty % p.unitsPerCase,
      balanceAfter: p.stockQty,
      unitCost: p.purchaseRate,
      referenceType: 'SEED',
      referenceNumber: 'OPENING-BAL',
      supplierName: 'Opening Warehouse Stock',
      remarks: 'Initial opening inventory',
      date: monthsAgo(5, 1),
    }))
  );

  // Sample Purchase Stock Inward GRNs
  await StockInward.insertMany([
    {
      companyId: demoCompany._id,
      inwardNumber: 'GRN-1001',
      supplierInvoiceNumber: 'FBB-INV-8821',
      principalId: principals[1]._id,
      supplierName: principals[1].name,
      inwardDate: daysAgo(12),
      items: [
        {
          productId: products[0]._id,
          productName: products[0].name,
          sku: products[0].sku,
          hsnCode: products[0].hsnCode,
          unitsPerCase: products[0].unitsPerCase,
          batchNotes: 'Batch DEC-A1',
          cases: 10,
          looseUnits: 0,
          totalUnits: 10 * products[0].unitsPerCase,
          purchaseRate: products[0].purchaseRate,
          gstRate: products[0].gstRate,
          taxableValue: round2(10 * products[0].unitsPerCase * products[0].purchaseRate),
          taxAmount: round2(10 * products[0].unitsPerCase * products[0].purchaseRate * (products[0].gstRate / 100)),
          lineTotal: round2(10 * products[0].unitsPerCase * products[0].purchaseRate * (1 + products[0].gstRate / 100)),
        },
        {
          productId: products[1]._id,
          productName: products[1].name,
          sku: products[1].sku,
          hsnCode: products[1].hsnCode,
          unitsPerCase: products[1].unitsPerCase,
          batchNotes: 'Batch DEC-M2',
          cases: 8,
          looseUnits: 4,
          totalUnits: 8 * products[1].unitsPerCase + 4,
          purchaseRate: products[1].purchaseRate,
          gstRate: products[1].gstRate,
          taxableValue: round2((8 * products[1].unitsPerCase + 4) * products[1].purchaseRate),
          taxAmount: round2((8 * products[1].unitsPerCase + 4) * products[1].purchaseRate * (products[1].gstRate / 100)),
          lineTotal: round2((8 * products[1].unitsPerCase + 4) * products[1].purchaseRate * (1 + products[1].gstRate / 100)),
        },
      ],
      totalItems: 2,
      totalCases: 18,
      totalLooseUnits: 4,
      totalUnits: 10 * products[0].unitsPerCase + 8 * products[1].unitsPerCase + 4,
      subtotal: round2(
        10 * products[0].unitsPerCase * products[0].purchaseRate +
          (8 * products[1].unitsPerCase + 4) * products[1].purchaseRate
      ),
      totalTax: round2(
        10 * products[0].unitsPerCase * products[0].purchaseRate * (products[0].gstRate / 100) +
          (8 * products[1].unitsPerCase + 4) * products[1].purchaseRate * (products[1].gstRate / 100)
      ),
      totalAmount: round2(
        10 * products[0].unitsPerCase * products[0].purchaseRate * (1 + products[0].gstRate / 100) +
          (8 * products[1].unitsPerCase + 4) * products[1].purchaseRate * (1 + products[1].gstRate / 100)
      ),
      remarks: 'FreshBrew primary warehouse replenishment',
    },
    {
      companyId: demoCompany._id,
      inwardNumber: 'GRN-1002',
      supplierInvoiceNumber: 'GHF-5410',
      principalId: principals[2]._id,
      supplierName: principals[2].name,
      inwardDate: daysAgo(5),
      items: [
        {
          productId: products[2]._id,
          productName: products[2].name,
          sku: products[2].sku,
          hsnCode: products[2].hsnCode,
          unitsPerCase: products[2].unitsPerCase,
          batchNotes: 'New Harvest Lot',
          cases: 12,
          looseUnits: 0,
          totalUnits: 12 * products[2].unitsPerCase,
          purchaseRate: products[2].purchaseRate,
          gstRate: products[2].gstRate,
          taxableValue: round2(12 * products[2].unitsPerCase * products[2].purchaseRate),
          taxAmount: round2(12 * products[2].unitsPerCase * products[2].purchaseRate * (products[2].gstRate / 100)),
          lineTotal: round2(12 * products[2].unitsPerCase * products[2].purchaseRate * (1 + products[2].gstRate / 100)),
        },
      ],
      totalItems: 1,
      totalCases: 12,
      totalLooseUnits: 0,
      totalUnits: 12 * products[2].unitsPerCase,
      subtotal: round2(12 * products[2].unitsPerCase * products[2].purchaseRate),
      totalTax: round2(12 * products[2].unitsPerCase * products[2].purchaseRate * (products[2].gstRate / 100)),
      totalAmount: round2(12 * products[2].unitsPerCase * products[2].purchaseRate * (1 + products[2].gstRate / 100)),
      remarks: 'Basmati Rice replenishment',
    },
  ]);

  // 5. Shops (Both Intra-State 27 and Inter-State 24, plus B2B GSTIN and B2C Unregistered)
  const shops = await Shop.insertMany([
    {
      companyId: demoCompany._id,
      name: 'Mahalaxmi Super Market',
      ownerName: 'Prakash Jain',
      gstin: '27AABCM4512R1Z9',
      stateCode: '27',
      stateName: 'Maharashtra',
      phone: '9820112233',
      address: 'Shop 4, Link Road, Andheri West',
      city: 'Mumbai',
      beatId: beats[0]._id,
      creditLimit: 150000,
      currentBalance: 0,
    },
    {
      companyId: demoCompany._id,
      name: 'Royal Provision & General Store',
      ownerName: 'Imran Merchant',
      gstin: '27AAACR7890K1Z4',
      stateCode: '27',
      stateName: 'Maharashtra',
      phone: '9820334455',
      address: 'Hill Road, Bandra West',
      city: 'Mumbai',
      beatId: beats[1]._id,
      creditLimit: 100000,
      currentBalance: 0,
    },
    {
      companyId: demoCompany._id,
      name: 'Sai Krupa Kirana Mart',
      ownerName: 'Ganesh Shetty',
      gstin: '',
      stateCode: '27',
      stateName: 'Maharashtra',
      phone: '9819556677',
      address: 'Gokhale Road, Thane West',
      city: 'Thane',
      beatId: beats[2]._id,
      creditLimit: 60000,
      currentBalance: 0,
    },
    {
      companyId: demoCompany._id,
      name: 'Gujarat Cash & Carry (Inter-State)',
      ownerName: 'Harishbhai Desai',
      gstin: '24AABCG3311H1Z6',
      stateCode: '24',
      stateName: 'Gujarat',
      phone: '9825011998',
      address: 'GIDC Phase II, Vapi',
      city: 'Vapi',
      beatId: beats[3]._id,
      creditLimit: 250000,
      currentBalance: 0,
    },
    {
      companyId: demoCompany._id,
      name: 'StarValue HyperMart',
      ownerName: 'Deepak Khanna',
      gstin: '27AAACS6621M1Z2',
      stateCode: '27',
      stateName: 'Maharashtra',
      phone: '9820778899',
      address: 'Lokhandwala Complex, Andheri West',
      city: 'Mumbai',
      beatId: beats[0]._id,
      creditLimit: 200000,
      currentBalance: 0,
    },
    {
      companyId: demoCompany._id,
      name: 'Annapurna Grocers',
      ownerName: 'Raghavendra Rao',
      gstin: '',
      stateCode: '27',
      stateName: 'Maharashtra',
      phone: '9821889900',
      address: 'Pali Naka, Bandra West',
      city: 'Mumbai',
      beatId: beats[1]._id,
      creditLimit: 45000,
      currentBalance: 0,
    },
  ]);

  // 6. Seed historical + today's Invoices across last 6 months so trend, status donut, GST, credit & daily reports populate immediately
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const invoiceSpecs = [
    {
      num: 'DC-1001',
      date: monthsAgo(5, 14),
      dueDate: monthsAgo(5, 29),
      shop: shops[0],
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[0]._id, cases: 5, looseUnits: 0 },
        { productId: products[2]._id, cases: 4, looseUnits: 2 },
      ],
      paidRatio: 1,
      mode: 'Bank',
    },
    {
      num: 'DC-1002',
      date: monthsAgo(4, 18),
      dueDate: monthsAgo(3, 2),
      shop: shops[3], // Inter-State Gujarat IGST
      salesman: salesmen[1],
      vehicle: vehicles[1],
      items: [
        { productId: products[3]._id, cases: 8, looseUnits: 0 },
        { productId: products[5]._id, cases: 5, looseUnits: 0 },
      ],
      paidRatio: 1,
      mode: 'UPI',
    },
    {
      num: 'DC-1003',
      date: monthsAgo(3, 10),
      dueDate: monthsAgo(3, 25),
      shop: shops[1],
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[1]._id, cases: 6, looseUnits: 4 },
        { productId: products[4]._id, cases: 3, looseUnits: 0 },
      ],
      paidRatio: 1,
      mode: 'Cheque',
    },
    {
      num: 'DC-1004',
      date: monthsAgo(2, 20),
      dueDate: monthsAgo(1, 5),
      shop: shops[4],
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[2]._id, cases: 6, looseUnits: 0 },
        { productId: products[3]._id, cases: 7, looseUnits: 0 },
        { productId: products[7]._id, cases: 10, looseUnits: 0 },
      ],
      paidRatio: 1,
      mode: 'Bank',
    },
    {
      num: 'DC-1005',
      date: monthsAgo(1, 15),
      dueDate: daysAgo(15), // Overdue
      shop: shops[0],
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[0]._id, cases: 6, looseUnits: 12 },
        { productId: products[4]._id, cases: 4, looseUnits: 0 },
        { productId: products[5]._id, cases: 4, looseUnits: 6 },
      ],
      paidRatio: 0,
      mode: null,
    },
    {
      num: 'DC-1006',
      date: daysAgo(18),
      dueDate: daysAgo(3), // Overdue
      shop: shops[2], // B2C Unregistered
      salesman: salesmen[1],
      vehicle: vehicles[1],
      items: [
        { productId: products[2]._id, cases: 3, looseUnits: 0 },
        { productId: products[6]._id, cases: 2, looseUnits: 5 },
      ],
      paidRatio: 0,
      mode: null,
    },
    {
      num: 'DC-1007',
      date: daysAgo(8),
      dueDate: daysAgo(-7),
      shop: shops[3], // Inter-State IGST partial
      salesman: salesmen[1],
      vehicle: vehicles[1],
      items: [
        { productId: products[1]._id, cases: 8, looseUnits: 0 },
        { productId: products[3]._id, cases: 6, looseUnits: 0 },
      ],
      paidRatio: 0.55,
      mode: 'Bank',
    },
    {
      num: 'DC-1008',
      date: daysAgo(4),
      dueDate: daysAgo(-11),
      shop: shops[1],
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[4]._id, cases: 3, looseUnits: 10 },
        { productId: products[7]._id, cases: 12, looseUnits: 0 },
      ],
      paidRatio: 0.4,
      mode: 'UPI',
    },
    {
      num: 'DC-1009',
      date: new Date(), // Today's bill for Daily Reports!
      dueDate: daysAgo(-15),
      shop: shops[4],
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[0]._id, cases: 4, looseUnits: 0 },
        { productId: products[1]._id, cases: 3, looseUnits: 6 },
        { productId: products[3]._id, cases: 4, looseUnits: 0 },
      ],
      paidRatio: 1,
      mode: 'UPI',
    },
    {
      num: 'DC-1010',
      date: new Date(), // Today's bill 2 for Daily Reports!
      dueDate: daysAgo(-15),
      shop: shops[5], // B2C
      salesman: salesmen[0],
      vehicle: vehicles[0],
      items: [
        { productId: products[2]._id, cases: 2, looseUnits: 3 },
        { productId: products[5]._id, cases: 2, looseUnits: 0 },
      ],
      paidRatio: 0.5,
      mode: 'Cash',
    },
  ];

  let receiptCounter = 1001;
  for (const spec of invoiceSpecs) {
    const computed = calculateInvoiceTotals({
      companyStateCode: demoCompany.stateCode,
      shopStateCode: spec.shop.stateCode,
      rawItems: spec.items,
      productMap,
    });

    const paidAmt = spec.paidRatio === 1 ? computed.grandTotal : Math.round(computed.grandTotal * spec.paidRatio);
    const balanceDue = round2(computed.grandTotal - paidAmt);
    let status = 'UNPAID';
    if (balanceDue <= 0) status = 'PAID';
    else if (paidAmt > 0) status = 'PARTIAL';
    else if (spec.dueDate < new Date()) status = 'OVERDUE';

    const inv = await Invoice.create({
      companyId: demoCompany._id,
      invoiceNumber: spec.num,
      invoiceDate: spec.date,
      dueDate: spec.dueDate,
      shopId: spec.shop._id,
      shopName: spec.shop.name,
      shopGstin: spec.shop.gstin || '',
      shopStateCode: spec.shop.stateCode,
      shopAddress: `${spec.shop.address}, ${spec.shop.city}`,
      supplyType: computed.supplyType,
      salesmanId: spec.salesman._id,
      vehicleId: spec.vehicle._id,
      beatId: spec.shop.beatId,
      items: computed.items,
      hsnSummary: computed.hsnSummary,
      subtotal: computed.subtotal,
      totalDiscount: computed.totalDiscount,
      cgstTotal: computed.cgstTotal,
      sgstTotal: computed.sgstTotal,
      igstTotal: computed.igstTotal,
      totalTax: computed.totalTax,
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      amountPaid: paidAmt,
      balanceDue,
      status,
    });

    if (balanceDue > 0) {
      await Shop.updateOne({ _id: spec.shop._id }, { $inc: { currentBalance: balanceDue } });
    }

    if (paidAmt > 0 && spec.mode) {
      await Payment.create({
        companyId: demoCompany._id,
        receiptNumber: `RCP-${receiptCounter++}`,
        paymentDate: spec.date,
        shopId: spec.shop._id,
        invoiceId: inv._id,
        amount: paidAmt,
        mode: spec.mode,
        referenceNumber: spec.mode === 'Cash' ? '' : `TXN${receiptCounter}92`,
        notes: `Payment for ${inv.invoiceNumber}`,
      });
    }
  }

  // 7. Seed Pending Sales Orders for Sales Order Queue
  await SalesOrder.insertMany([
    {
      companyId: demoCompany._id,
      orderNumber: 'SO-1001',
      orderDate: new Date(),
      shopId: shops[0]._id,
      salesmanId: salesmen[0]._id,
      beatId: beats[0]._id,
      items: [
        {
          productId: products[0]._id,
          productName: products[0].name,
          hsnCode: products[0].hsnCode,
          unitsPerCase: products[0].unitsPerCase,
          cases: 3,
          looseUnits: 6,
          totalUnits: 78,
          rate: products[0].rate,
          gstRate: products[0].gstRate,
          lineTotal: round2(78 * products[0].rate * 1.28),
        },
        {
          productId: products[3]._id,
          productName: products[3].name,
          hsnCode: products[3].hsnCode,
          unitsPerCase: products[3].unitsPerCase,
          cases: 2,
          looseUnits: 0,
          totalUnits: 24,
          rate: products[3].rate,
          gstRate: products[3].gstRate,
          lineTotal: round2(24 * products[3].rate * 1.05),
        },
      ],
      subtotal: round2(78 * products[0].rate + 24 * products[3].rate),
      taxAmount: round2(78 * products[0].rate * 0.28 + 24 * products[3].rate * 0.05),
      totalAmount: Math.round(78 * products[0].rate * 1.28 + 24 * products[3].rate * 1.05),
      status: 'PENDING',
      notes: 'Urgent afternoon van delivery',
    },
    {
      companyId: demoCompany._id,
      orderNumber: 'SO-1002',
      orderDate: daysAgo(1),
      shopId: shops[3]._id,
      salesmanId: salesmen[1]._id,
      beatId: beats[3]._id,
      items: [
        {
          productId: products[1]._id,
          productName: products[1].name,
          hsnCode: products[1].hsnCode,
          unitsPerCase: products[1].unitsPerCase,
          cases: 4,
          looseUnits: 0,
          totalUnits: 48,
          rate: products[1].rate,
          gstRate: products[1].gstRate,
          lineTotal: round2(48 * products[1].rate * 1.12),
        },
      ],
      subtotal: round2(48 * products[1].rate),
      taxAmount: round2(48 * products[1].rate * 0.12),
      totalAmount: Math.round(48 * products[1].rate * 1.12),
      status: 'PENDING',
      notes: 'Inter-state IGST order - dispatch via Bolero',
    },
  ]);

  // 8. Seed basic data for second company (Apex FMCG Distributors) so switching companies shows real isolated data!
  const apexBeat = await Beat.create({
    companyId: apexCompany._id,
    name: 'Indiranagar & Koramangala',
    areaCode: 'BLR-01 · East Bengaluru',
    deliveryDay: 'Tuesday',
    status: 'Active',
  });

  const apexProduct = await Product.create({
    companyId: apexCompany._id,
    name: 'Deccan Filter Coffee Powder 500g',
    sku: 'APX-COF-500',
    hsnCode: '09012110',
    gstRate: 5,
    unitsPerCase: 20,
    rate: 215,
    mrp: 260,
    purchaseRate: 185,
    stockQty: 300,
    minStockLevel: 40,
    unit: 'PKT',
  });

  const apexShop = await Shop.create({
    companyId: apexCompany._id,
    name: 'Nandini Mart Bengaluru',
    ownerName: 'Mahesh Gowda',
    gstin: '29AAACN1122D1Z7',
    stateCode: '29',
    stateName: 'Karnataka',
    phone: '9845112233',
    address: '100 Feet Road, Indiranagar',
    city: 'Bengaluru',
    beatId: apexBeat._id,
    creditLimit: 120000,
    currentBalance: 0,
  });

  const apexCalc = calculateInvoiceTotals({
    companyStateCode: apexCompany.stateCode,
    shopStateCode: apexShop.stateCode,
    rawItems: [{ productId: apexProduct._id, cases: 3, looseUnits: 0 }],
    productMap: new Map([[apexProduct._id.toString(), apexProduct]]),
  });

  await Invoice.create({
    companyId: apexCompany._id,
    invoiceNumber: 'APX-2001',
    invoiceDate: daysAgo(3),
    dueDate: daysAgo(-12),
    shopId: apexShop._id,
    shopName: apexShop.name,
    shopGstin: apexShop.gstin,
    shopStateCode: apexShop.stateCode,
    shopAddress: apexShop.address,
    supplyType: apexCalc.supplyType,
    beatId: apexBeat._id,
    items: apexCalc.items,
    hsnSummary: apexCalc.hsnSummary,
    subtotal: apexCalc.subtotal,
    totalDiscount: 0,
    cgstTotal: apexCalc.cgstTotal,
    sgstTotal: apexCalc.sgstTotal,
    igstTotal: apexCalc.igstTotal,
    totalTax: apexCalc.totalTax,
    roundOff: apexCalc.roundOff,
    grandTotal: apexCalc.grandTotal,
    amountPaid: 0,
    balanceDue: apexCalc.grandTotal,
    status: 'UNPAID',
  });

  await Shop.updateOne({ _id: apexShop._id }, { $inc: { currentBalance: apexCalc.grandTotal } });

  console.log('Seed completed: Demo Company + Apex FMCG Distributors populated.');
};
