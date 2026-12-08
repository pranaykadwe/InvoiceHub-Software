import express from 'express';
import SalesOrder from '../models/SalesOrder.js';
import Product from '../models/Product.js';
import Shop from '../models/Shop.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { createInvoiceAtomic } from '../services/invoiceService.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/sales-orders
router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    const query = { companyId: req.companyId };
    if (status && status !== 'ALL') {
      query.status = status;
    }

    const orders = await SalesOrder.find(query)
      .populate('shopId', 'name gstin stateCode stateName phone beatId')
      .populate('salesmanId', 'name employeeCode code phone assignedVehicleId')
      .populate('beatId', 'name areaCode deliveryDay')
      .populate('convertedInvoiceId', 'invoiceNumber grandTotal status')
      .sort({ orderDate: -1, createdAt: -1 });

    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// POST /api/sales-orders
router.post('/', async (req, res, next) => {
  try {
    const { shopId, salesmanId, beatId, orderDate, items: rawItems, notes } = req.body;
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
      items,
      subtotal,
      taxAmount,
      totalAmount: Math.round(subtotal + taxAmount),
      status: 'PENDING',
      notes: notes || '',
    });

    const populated = await SalesOrder.findById(order._id)
      .populate('shopId', 'name gstin stateCode stateName phone')
      .populate('salesmanId', 'name employeeCode')
      .populate('beatId', 'name areaCode');

    res.status(201).json({ order: populated });
  } catch (err) {
    next(err);
  }
});

// POST /api/sales-orders/:id/convert
router.post('/:id/convert', async (req, res, next) => {
  try {
    const order = await SalesOrder.findOne({ _id: req.params.id, companyId: req.companyId }).populate(
      'salesmanId',
      'assignedVehicleId'
    );

    if (!order) {
      return res.status(404).json({ message: 'Sales order not found' });
    }
    if (order.status === 'CONVERTED') {
      return res.status(400).json({ message: 'Sales order is already converted to an invoice' });
    }
    if (order.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled sales orders cannot be converted' });
    }

    const invoice = await createInvoiceAtomic({
      companyId: req.companyId,
      shopId: order.shopId,
      items: order.items.map((item) => ({
        productId: item.productId,
        cases: item.cases,
        looseUnits: item.looseUnits,
        rate: item.rate,
      })),
      salesmanId: order.salesmanId?._id || order.salesmanId || null,
      vehicleId: req.body.vehicleId || order.salesmanId?.assignedVehicleId || null,
      beatId: order.beatId || null,
      salesOrderId: order._id,
      notes: req.body.notes || `Converted from ${order.orderNumber}`,
    });

    res.status(201).json({ invoice, orderId: order._id });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ message: err.message });
    }
    next(err);
  }
});

// PATCH /api/sales-orders/:id/status
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const order = await SalesOrder.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: { status } },
      { new: true }
    );
    if (!order) {
      return res.status(404).json({ message: 'Sales order not found' });
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

export default router;
