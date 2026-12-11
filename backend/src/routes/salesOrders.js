import express from 'express';
import SalesOrder from '../models/SalesOrder.js';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import Shop from '../models/Shop.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { createInvoiceAtomic } from '../services/invoiceService.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

const formatCasePcs = (units, perCase = 1) => {
  const safeUnits = Math.max(0, Number(units || 0));
  const safePerCase = Math.max(1, Number(perCase || 1));
  const cases = Math.floor(safeUnits / safePerCase);
  const pcs = safeUnits % safePerCase;
  return `${cases}-${pcs}`;
};

const resolveOrderPrincipal = async (order, companyId) => {
  if (order.principalId) return order.principalId._id || order.principalId;
  const productIds = (order.items || []).map((i) => i.productId).filter(Boolean);
  if (!productIds.length) return null;
  const prod = await Product.findOne({ _id: { $in: productIds }, companyId, principalId: { $ne: null } }).select(
    'principalId'
  );
  return prod?.principalId || null;
};

const convertOrderToInvoice = async (order, companyId, body = {}) => {
  if (!order) {
    const err = new Error('Sales order not found');
    err.statusCode = 404;
    throw err;
  }
  if (order.status === 'CONVERTED' || order.status === 'APPROVED') {
    const err = new Error('Sales order is already approved and converted to an invoice');
    err.statusCode = 400;
    throw err;
  }
  if (order.status === 'CANCELLED' || order.status === 'REJECTED') {
    const err = new Error(`${order.status.toLowerCase()} sales orders cannot be approved`);
    err.statusCode = 400;
    throw err;
  }

  const principalId = await resolveOrderPrincipal(order, companyId);

  return createInvoiceAtomic({
    companyId,
    shopId: order.shopId,
    items: (order.items || []).map((item) => ({
      productId: item.productId,
      cases: item.cases,
      looseUnits: item.looseUnits,
      rate: item.rate,
    })),
    salesmanId: order.salesmanId?._id || order.salesmanId || null,
    vehicleId: body.vehicleId || order.salesmanId?.assignedVehicleId || null,
    beatId: order.beatId || null,
    principalId,
    salesOrderId: order._id,
    notes: body.notes || `Converted from ${order.orderNumber}`,
  });
};

// GET /api/orders & /api/sales-orders
router.get('/', async (req, res, next) => {
  try {
    const { status, salesmanId, beatId, startDate, endDate, search } = req.query;
    const query = { companyId: req.companyId };
    if (status && status !== 'ALL') {
      if (status === 'APPROVED') {
        query.status = { $in: ['CONVERTED', 'APPROVED'] };
      } else {
        query.status = status;
      }
    }
    if (salesmanId) query.salesmanId = salesmanId;
    if (beatId) query.beatId = beatId;
    if (startDate || endDate) {
      query.orderDate = {};
      if (startDate) query.orderDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.orderDate.$lte = end;
      }
    }

    const [orders, products, principals] = await Promise.all([
      SalesOrder.find(query)
        .populate('shopId', 'name partyCode gstin stateCode stateName phone beatId')
        .populate('salesmanId', 'name employeeCode code phone assignedVehicleId')
        .populate('beatId', 'name areaCode deliveryDay')
        .populate('principalId', 'name code')
        .populate('convertedInvoiceId', 'invoiceNumber grandTotal status')
        .sort({ orderDate: -1, createdAt: -1 }),
      Product.find({ companyId: req.companyId }).select('name stockQty unitsPerCase principalId'),
      Principal.find({ companyId: req.companyId }).select('name'),
    ]);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));
    const principalNameMap = new Map(principals.map((p) => [p._id.toString(), p.name]));

    let enriched = orders.map((ord) => {
      const obj = ord.toObject();
      const principalSet = new Set();
      if (obj.principalId?.name) {
        principalSet.add(obj.principalId.name);
      }

      let totalPieces = 0;
      let computedPreTax = 0;
      const stockWarnings = [];

      const itemsWithStock = (obj.items || []).map((item) => {
        const prod = item.productId ? productMap.get(item.productId.toString()) : null;
        if (prod?.principalId) {
          const prName = principalNameMap.get(prod.principalId.toString());
          if (prName) principalSet.add(prName);
        }

        const totalUnits = Number(item.totalUnits || 0);
        const perCase = prod?.unitsPerCase || item.unitsPerCase || 1;
        totalPieces += totalUnits;
        computedPreTax += totalUnits * Number(item.rate || 0);

        const availableStock = prod ? Number(prod.stockQty || 0) : 0;
        if (obj.status === 'PENDING' && availableStock < totalUnits) {
          const leftLabel = formatCasePcs(availableStock, perCase);
          const neededLabel = formatCasePcs(totalUnits, perCase);
          stockWarnings.push({
            productId: item.productId,
            productName: item.productName,
            stockQty: availableStock,
            neededUnits: totalUnits,
            leftLabel,
            neededLabel,
            message: `Not enough stock of ${item.productName}: ${leftLabel} left, ${neededLabel} needed`,
          });
        }

        return {
          ...item,
          availableStock,
        };
      });

      const principalNames = Array.from(principalSet).join(', ') || '—';
      const approxValue = Number(obj.subtotal || 0) > 0 ? round2(obj.subtotal) : round2(computedPreTax);

      return {
        ...obj,
        items: itemsWithStock,
        principalNames,
        totalPieces,
        approxValue,
        stockWarnings,
        hasStockShortage: stockWarnings.length > 0,
      };
    });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      enriched = enriched.filter(
        (o) =>
          o.orderNumber?.toLowerCase().includes(q) ||
          o.shopId?.name?.toLowerCase().includes(q) ||
          o.shopId?.partyCode?.toLowerCase().includes(q)
      );
    }

    res.json({ orders: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders & /api/sales-orders
router.post('/', async (req, res, next) => {
  try {
    const { shopId, salesmanId, beatId, principalId, orderDate, items: rawItems, notes } = req.body;
    if (!shopId || !rawItems?.length) {
      return res.status(400).json({ message: 'Shop and at least one item are required' });
    }

    const shop = await Shop.findOne({ _id: shopId, companyId: req.companyId });
    if (!shop) {
      return res.status(404).json({ message: 'Shop not found' });
    }

    const productIds = rawItems.map((i) => i.productId);
    const products = await Product.find({ _id: { $in: productIds }, companyId: req.companyId });
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    let subtotal = 0;
    let taxAmount = 0;
    const items = [];

    for (const raw of rawItems) {
      const product = productMap.get(String(raw.productId));
      if (!product) {
        return res.status(400).json({ message: `Product not found: ${raw.productId}` });
      }
      const cases = Math.max(0, Number(raw.cases || 0));
      const looseUnits = Math.max(0, Number(raw.looseUnits || 0));
      const totalUnits = cases * product.unitsPerCase + looseUnits;
      if (totalUnits <= 0) {
        return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
      }
      const rate = raw.rate !== undefined ? Number(raw.rate) : product.rate;
      const taxable = round2(totalUnits * rate);
      const tax = round2((taxable * product.gstRate) / 100);
      const lineTotal = round2(taxable + tax);

      subtotal = round2(subtotal + taxable);
      taxAmount = round2(taxAmount + tax);
      items.push({
        productId: product._id,
        productName: product.name,
        hsnCode: product.hsnCode,
        unitsPerCase: product.unitsPerCase,
        cases,
        looseUnits,
        totalUnits,
        rate,
        gstRate: product.gstRate,
        lineTotal,
      });
    }

    const count = await SalesOrder.countDocuments({ companyId: req.companyId });
    const orderNumber = `SO-${String(1001 + count).padStart(4, '0')}`;

    const order = await SalesOrder.create({
      companyId: req.companyId,
      orderNumber,
      orderDate: orderDate ? new Date(orderDate) : new Date(),
      shopId: shop._id,
      salesmanId: salesmanId || null,
      beatId: beatId || shop.beatId || null,
      principalId: principalId || null,
      items,
      subtotal,
      taxAmount,
      totalAmount: Math.round(subtotal + taxAmount),
      status: 'PENDING',
      notes: notes || '',
    });

    const populated = await SalesOrder.findById(order._id)
      .populate('shopId', 'name partyCode gstin stateCode stateName phone')
      .populate('salesmanId', 'name employeeCode')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code');

    res.status(201).json({ order: populated });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/approve-all (Approve all waiting orders or a specific orderIds subset)
router.post('/approve-all', async (req, res, next) => {
  try {
    const { orderIds } = req.body || {};
    const query = { companyId: req.companyId, status: 'PENDING' };
    if (Array.isArray(orderIds) && orderIds.length > 0) {
      query._id = { $in: orderIds };
    }

    const waitingOrders = await SalesOrder.find(query)
      .populate('salesmanId', 'assignedVehicleId')
      .sort({ orderDate: 1, createdAt: 1 });

    if (waitingOrders.length === 0) {
      return res.json({
        approvedCount: 0,
        approvedOrders: [],
        skipped: [],
        message: 'No waiting sales orders to approve.',
      });
    }

    const approvedOrders = [];
    const skipped = [];

    let billingBlock;
    for (const order of waitingOrders) {
      if (billingBlock) {
        skipped.push({ orderId: order._id, orderNumber: order.orderNumber, reason: billingBlock.message });
        continue;
      }
      try {
        const invoice = await convertOrderToInvoice(order, req.companyId, req.body);
        approvedOrders.push({
          orderId: order._id,
          orderNumber: order.orderNumber,
          invoiceId: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          grandTotal: invoice.grandTotal,
        });
      } catch (err) {
        if (err.billingCode) billingBlock = { code: err.billingCode, message: err.message };
        skipped.push({
          orderId: order._id,
          orderNumber: order.orderNumber,
          reason: err.message || 'Insufficient stock',
        });
      }
    }

    res.status(billingBlock && !approvedOrders.length ? 409 : 200).json({
      ...(billingBlock ? { billingBlock } : {}),
      approvedCount: approvedOrders.length,
      approvedOrders,
      skipped,
      message:
        approvedOrders.length > 0
          ? `Approved ${approvedOrders.length} order${approvedOrders.length === 1 ? '' : 's'} into invoices${
              skipped.length ? `; ${skipped.length} skipped` : ''
            }.`
          : `No orders could be approved (${skipped[0]?.reason || 'insufficient stock'}).`,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/approve & /api/sales-orders/:id/convert
const handleApproveSingle = async (req, res, next) => {
  try {
    const order = await SalesOrder.findOne({ _id: req.params.id, companyId: req.companyId }).populate(
      'salesmanId',
      'assignedVehicleId'
    );
    const invoice = await convertOrderToInvoice(order, req.companyId, req.body);
    res.status(201).json({ invoice, orderId: order._id });
  } catch (err) {
    if (err.billingCode) return next(err);
    if (err.statusCode) {
      return res.status(err.statusCode).json({ message: err.message });
    }
    next(err);
  }
};

router.post('/:id/approve', handleApproveSingle);
router.post('/:id/convert', handleApproveSingle);

// PATCH /api/orders/:id/status
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const allowed = ['PENDING', 'CONVERTED', 'APPROVED', 'REJECTED', 'CANCELLED'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `Invalid status: ${status}` });
    }
    const update = { status };
    if (notes !== undefined) update.notes = notes;

    const order = await SalesOrder.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: update },
      { new: true }
    )
      .populate('shopId', 'name partyCode gstin stateCode stateName phone')
      .populate('salesmanId', 'name employeeCode')
      .populate('beatId', 'name areaCode')
      .populate('convertedInvoiceId', 'invoiceNumber grandTotal status');

    if (!order) {
      return res.status(404).json({ message: 'Sales order not found' });
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

export default router;
