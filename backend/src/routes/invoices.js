import express from 'express';
import mongoose from 'mongoose';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import Shop from '../models/Shop.js';
import StockLedger from '../models/StockLedger.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { createInvoiceAtomic } from '../services/invoiceService.js';
import { calculateInvoiceTotals, round2 } from '../utils/gstCalculator.js';
import { streamInvoicePdf } from '../utils/invoicePdf.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

const buildInvoiceActivities = (invoice, payments) => {
  const existing = Array.isArray(invoice.activities) ? [...invoice.activities] : [];
  if (existing.length === 0) {
    existing.push({
      action: 'Invoice created',
      actorName: invoice.creatorName || invoice.createdBy?.name || 'Admin',
      note: `Generated ${invoice.invoiceNumber}`,
      timestamp: invoice.createdAt || invoice.invoiceDate,
    });
    for (const p of payments || []) {
      existing.push({
        action: `Payment recorded (₹ ${Number(p.amount || 0).toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })})`,
        actorName: p.recordedBy?.name || 'Admin',
        note: `${p.mode}${p.referenceNumber ? ` · ${p.referenceNumber}` : ''}`,
        timestamp: p.paymentDate || p.createdAt,
      });
    }
    if (invoice.status === 'CANCELLED') {
      existing.push({
        action: 'Invoice cancelled',
        actorName: 'Admin',
        note: 'Stock restored',
        timestamp: invoice.updatedAt || invoice.createdAt,
      });
    }
  }
  return existing.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
};

// GET /api/invoices
router.get('/', async (req, res, next) => {
  try {
    const { status, shopId, beatId, principalId, startDate, endDate, search } = req.query;
    const query = { companyId: req.companyId };

    if (status && status !== 'ALL') {
      if (status === 'OVERDUE') {
        query.$or = [
          { status: 'OVERDUE' },
          { status: { $in: ['UNPAID', 'PARTIAL'] }, dueDate: { $lt: new Date() } },
        ];
      } else {
        query.status = status;
      }
    }

    if (shopId) query.shopId = shopId;
    if (beatId) query.beatId = beatId;
    if (principalId) query.principalId = principalId;

    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) query.invoiceDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }

    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$and = query.$and || [];
      query.$and.push({
        $or: [{ invoiceNumber: regex }, { shopName: regex }, { shopGstin: regex }],
      });
    }

    const [invoices, products, principals] = await Promise.all([
      Invoice.find(query)
        .populate('shopId', 'name gstin phone stateCode stateName beatId')
        .populate('salesmanId', 'name employeeCode')
        .populate('vehicleId', 'vehicleNumber vehicleType driverName')
        .populate('beatId', 'name areaCode')
        .populate('principalId', 'name code')
        .sort({ invoiceDate: -1, createdAt: -1 }),
      Product.find({ companyId: req.companyId }).select('principalId'),
      Principal.find({ companyId: req.companyId }).select('name'),
    ]);

    const principalNameMap = new Map(principals.map((p) => [p._id.toString(), p.name]));
    const prodPrincipalMap = new Map(
      products.map((p) => [p._id.toString(), p.principalId ? p.principalId.toString() : null])
    );

    const enriched = invoices.map((inv) => {
      const obj = inv.toObject();
      let resolvedPrincipalId = obj.principalId?._id?.toString() || null;
      let principalName = obj.principalId?.name || '';
      if (!principalName && obj.items?.length) {
        const firstPid = obj.items[0].productId?.toString();
        const inferredPrId = firstPid ? prodPrincipalMap.get(firstPid) : null;
        if (inferredPrId) {
          resolvedPrincipalId = inferredPrId;
          principalName = principalNameMap.get(inferredPrId) || '';
        }
      }
      return {
        ...obj,
        resolvedPrincipalId,
        principalName: principalName || '—',
      };
    });

    res.json({ invoices: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id/pdf
router.get('/:id/pdf', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID' });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId })
      .populate('shopId', 'name ownerName gstin phone address city stateCode stateName')
      .populate('salesmanId', 'name employeeCode')
      .populate('vehicleId', 'vehicleNumber vehicleType driverName')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code');

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    streamInvoicePdf({
      invoice,
      company: req.company,
      res,
      download: req.query.download === '1' || req.query.download === 'true',
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID' });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId })
      .populate('shopId', 'name ownerName gstin phone address city stateCode stateName beatId')
      .populate('salesmanId', 'name employeeCode phone')
      .populate('vehicleId', 'vehicleNumber vehicleType driverName driverPhone')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code')
      .populate('createdBy', 'name email');

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    const payments = await Payment.find({ companyId: req.companyId, invoiceId: invoice._id })
      .populate('recordedBy', 'name')
      .sort({
        paymentDate: -1,
      });

    const activities = buildInvoiceActivities(invoice, payments);

    res.json({ invoice, payments, activities, company: req.company });
  } catch (err) {
    next(err);
  }
});

// POST /api/invoices
router.post('/', async (req, res, next) => {
  try {
    const invoice = await createInvoiceAtomic({
      companyId: req.companyId,
      shopId: req.body.shopId,
      items: req.body.items,
      invoiceDate: req.body.invoiceDate,
      dueDate: req.body.dueDate,
      salesmanId: req.body.salesmanId || null,
      vehicleId: req.body.vehicleId || null,
      beatId: req.body.beatId || null,
      principalId: req.body.principalId || null,
      salesOrderId: req.body.salesOrderId || null,
      transportMode: req.body.transportMode || '',
      ewayBillNo: req.body.ewayBillNo || '',
      invoiceDiscountType: req.body.invoiceDiscountType || 'NONE',
      invoiceDiscountValue: req.body.invoiceDiscountValue || 0,
      notes: req.body.notes || '',
      createdBy: req.user?._id || null,
      creatorName: req.user?.name || 'Admin',
    });

    const populated = await Invoice.findById(invoice._id)
      .populate('shopId', 'name gstin phone stateCode stateName')
      .populate('salesmanId', 'name employeeCode')
      .populate('vehicleId', 'vehicleNumber driverName')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code');

    res.status(201).json({ invoice: populated });
  } catch (err) {
    if (err.billingCode) return next(err);
      if (err.statusCode) {
      return res.status(err.statusCode).json({ message: err.message });
    }
    next(err);
  }
});

// PATCH /api/invoices/:id (Mark Paid, Cancel, or update metadata)
router.patch('/:id', async (req, res, next) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    const { status, mode = 'Cash', notes, dueDate } = req.body;

    if (status === 'PAID' && invoice.status !== 'PAID') {
      const remaining = round2(invoice.balanceDue);
      if (remaining > 0) {
        const count = await Payment.countDocuments({ companyId: req.companyId });
        const receiptNumber = `RCP-${String(1001 + count).padStart(4, '0')}`;
        await Payment.create({
          companyId: req.companyId,
          receiptNumber,
          paymentDate: new Date(),
          shopId: invoice.shopId,
          invoiceId: invoice._id,
          amount: remaining,
          mode,
          notes: `Marked paid for ${invoice.invoiceNumber}`,
          recordedBy: req.user._id,
        });
        await Shop.updateOne(
          { _id: invoice.shopId, companyId: req.companyId },
          { $inc: { currentBalance: -remaining } }
        );
      }
      invoice.amountPaid = invoice.grandTotal;
      invoice.balanceDue = 0;
      invoice.status = 'PAID';
    } else if (status === 'CANCELLED' && invoice.status !== 'CANCELLED') {
      // Restore stock and remove remaining balance
      for (const item of invoice.items || []) {
        const updatedProd = await Product.findOneAndUpdate(
          { _id: item.productId, companyId: req.companyId },
          { $inc: { stockQty: item.totalUnits } },
          { new: true }
        );
        if (updatedProd) {
          await StockLedger.create({
            companyId: req.companyId,
            productId: item.productId,
            type: 'RETURN',
            quantity: item.totalUnits,
            quantityChange: item.totalUnits,
            cases: item.cases || 0,
            looseUnits: item.looseUnits || 0,
            balanceAfter: updatedProd.stockQty,
            referenceType: 'INVOICE',
            referenceId: invoice._id,
            referenceNumber: invoice.invoiceNumber,
            remarks: `Invoice ${invoice.invoiceNumber} cancelled`,
          });
        }
      }
      if (invoice.balanceDue > 0) {
        await Shop.updateOne(
          { _id: invoice.shopId, companyId: req.companyId },
          { $inc: { currentBalance: -invoice.balanceDue } }
        );
      }
      invoice.balanceDue = 0;
      invoice.status = 'CANCELLED';
    } else if (status && status !== invoice.status) {
      invoice.status = status;
    }

    if (notes !== undefined) invoice.notes = notes;
    if (dueDate !== undefined) invoice.dueDate = dueDate ? new Date(dueDate) : invoice.dueDate;

    await invoice.save();
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

// POST /api/invoices/:id/payments
router.post('/:id/payments', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID' });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    if (invoice.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cannot record payment on a cancelled invoice' });
    }

    const { amount, date, mode = 'Cash', referenceNumber = '', notes = '' } = req.body;
    const payAmt = round2(Number(amount || 0));
    const currentBalance = round2(Number(invoice.balanceDue || 0));

    if (payAmt <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }
    if (currentBalance <= 0) {
      return res.status(400).json({ message: 'Invoice is already fully paid' });
    }
    const appliedAmt = Math.min(payAmt, currentBalance);

    const count = await Payment.countDocuments({ companyId: req.companyId });
    const receiptNumber = `RCP-${String(1001 + count).padStart(4, '0')}`;
    const validModes = ['Cash', 'UPI', 'Bank', 'Cheque'];
    const resolvedMode = validModes.includes(mode) ? mode : 'Cash';
    const paymentDate = date ? new Date(date) : new Date();

    const payment = await Payment.create({
      companyId: req.companyId,
      receiptNumber,
      paymentDate,
      shopId: invoice.shopId,
      invoiceId: invoice._id,
      amount: appliedAmt,
      mode: resolvedMode,
      referenceNumber: String(referenceNumber || '').trim(),
      notes: String(notes || '').trim() || `Payment for ${invoice.invoiceNumber}`,
      recordedBy: req.user._id,
    });

    await Shop.updateOne(
      { _id: invoice.shopId, companyId: req.companyId },
      { $inc: { currentBalance: -appliedAmt } }
    );

    invoice.amountPaid = round2(Number(invoice.amountPaid || 0) + appliedAmt);
    invoice.balanceDue = Math.max(0, round2(Number(invoice.grandTotal || 0) - invoice.amountPaid));
    invoice.status = invoice.balanceDue <= 0 ? 'PAID' : 'PARTIAL';
    if (invoice.balanceDue <= 0) {
      invoice.settledAt = paymentDate;
    }

    const actorName = req.user?.name || 'Admin';
    const amtFmt = appliedAmt.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    if (!Array.isArray(invoice.activities) || invoice.activities.length === 0) {
      invoice.activities = [
        {
          action: 'Invoice created',
          actorName: invoice.creatorName || 'Admin',
          note: `Generated ${invoice.invoiceNumber}`,
          timestamp: invoice.createdAt || invoice.invoiceDate,
        },
      ];
    }
    invoice.activities.push({
      action: `Payment recorded (₹ ${amtFmt})`,
      actorName,
      note: `${resolvedMode}${referenceNumber ? ` · ${referenceNumber}` : ''}`,
      timestamp: new Date(),
    });

    await invoice.save();

    const populated = await Invoice.findById(invoice._id)
      .populate('shopId', 'name ownerName gstin phone address city stateCode stateName beatId')
      .populate('salesmanId', 'name employeeCode phone')
      .populate('vehicleId', 'vehicleNumber vehicleType driverName driverPhone')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code')
      .populate('createdBy', 'name email');

    const payments = await Payment.find({ companyId: req.companyId, invoiceId: invoice._id })
      .populate('recordedBy', 'name')
      .sort({ paymentDate: -1 });

    res.status(201).json({
      invoice: populated,
      payment,
      payments,
      activities: buildInvoiceActivities(populated, payments),
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/invoices/:id/cancel
router.patch('/:id/cancel', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID' });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    if (invoice.status === 'CANCELLED') {
      return res.json({ invoice, activities: buildInvoiceActivities(invoice, []) });
    }

    for (const item of invoice.items || []) {
      const updatedProd = await Product.findOneAndUpdate(
        { _id: item.productId, companyId: req.companyId },
        { $inc: { stockQty: item.totalUnits } },
        { new: true }
      );
      if (updatedProd) {
        await StockLedger.create({
          companyId: req.companyId,
          productId: item.productId,
          type: 'RETURN',
          quantity: item.totalUnits,
          quantityChange: item.totalUnits,
          cases: item.cases || 0,
          looseUnits: item.looseUnits || 0,
          balanceAfter: updatedProd.stockQty,
          referenceType: 'INVOICE',
          referenceId: invoice._id,
          referenceNumber: invoice.invoiceNumber,
          remarks: `Invoice ${invoice.invoiceNumber} cancelled`,
        });
      }
    }

    if (invoice.balanceDue > 0) {
      await Shop.updateOne(
        { _id: invoice.shopId, companyId: req.companyId },
        { $inc: { currentBalance: -invoice.balanceDue } }
      );
    }

    invoice.balanceDue = 0;
    invoice.status = 'CANCELLED';
    if (!Array.isArray(invoice.activities) || invoice.activities.length === 0) {
      invoice.activities = [
        {
          action: 'Invoice created',
          actorName: invoice.creatorName || 'Admin',
          note: `Generated ${invoice.invoiceNumber}`,
          timestamp: invoice.createdAt || invoice.invoiceDate,
        },
      ];
    }
    invoice.activities.push({
      action: 'Invoice cancelled',
      actorName: req.user?.name || 'Admin',
      note: 'Stock restored to inventory',
      timestamp: new Date(),
    });

    await invoice.save();

    const populated = await Invoice.findById(invoice._id)
      .populate('shopId', 'name ownerName gstin phone address city stateCode stateName beatId')
      .populate('salesmanId', 'name employeeCode phone')
      .populate('vehicleId', 'vehicleNumber vehicleType driverName driverPhone')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code')
      .populate('createdBy', 'name email');

    const payments = await Payment.find({ companyId: req.companyId, invoiceId: invoice._id })
      .populate('recordedBy', 'name')
      .sort({ paymentDate: -1 });

    res.json({
      invoice: populated,
      payments,
      activities: buildInvoiceActivities(populated, payments),
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/invoices/:id (Edit invoice)
router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID' });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    if (invoice.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled invoices cannot be edited' });
    }

    const {
      shopId = invoice.shopId,
      items: rawItems,
      invoiceDate,
      dueDate,
      salesmanId = null,
      vehicleId = null,
      beatId = null,
      principalId = null,
      transportMode = '',
      ewayBillNo = '',
      invoiceDiscountType = 'NONE',
      invoiceDiscountValue = 0,
      notes = '',
    } = req.body;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ message: 'At least one line item is required' });
    }

    const shop = await Shop.findOne({ _id: shopId, companyId: req.companyId });
    if (!shop) {
      return res.status(404).json({ message: 'Shop not found' });
    }

    // Restore previous stock first
    for (const oldItem of invoice.items || []) {
      await Product.updateOne(
        { _id: oldItem.productId, companyId: req.companyId },
        { $inc: { stockQty: Number(oldItem.totalUnits || 0) } }
      );
    }

    const productIds = rawItems.map((i) => i.productId);
    const products = await Product.find({ _id: { $in: productIds }, companyId: req.companyId });
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const computed = calculateInvoiceTotals({
      companyStateCode: req.company.stateCode,
      shopStateCode: shop.stateCode,
      rawItems,
      productMap,
      invoiceDiscountType,
      invoiceDiscountValue,
    });

    // Deduct updated stock
    for (const item of computed.items) {
      await Product.updateOne(
        { _id: item.productId, companyId: req.companyId },
        { $inc: { stockQty: -Number(item.totalUnits || 0) }, $set: { stockTracked: true } }
      );
    }

    const prevGrandTotal = Number(invoice.grandTotal || 0);
    const grandDelta = round2(computed.grandTotal - prevGrandTotal);
    if (grandDelta !== 0) {
      await Shop.updateOne(
        { _id: shop._id, companyId: req.companyId },
        { $inc: { currentBalance: grandDelta } }
      );
    }

    invoice.shopId = shop._id;
    invoice.shopName = shop.name;
    invoice.shopGstin = shop.gstin || '';
    invoice.shopStateCode = shop.stateCode;
    invoice.shopAddress = [shop.address, shop.city].filter(Boolean).join(', ');
    invoice.supplyType = computed.supplyType;
    invoice.invoiceDate = invoiceDate ? new Date(invoiceDate) : invoice.invoiceDate;
    invoice.dueDate = dueDate ? new Date(dueDate) : invoice.dueDate;
    invoice.salesmanId = salesmanId || null;
    invoice.vehicleId = vehicleId || null;
    invoice.beatId = beatId || shop.beatId || null;
    invoice.principalId = principalId || null;
    invoice.transportMode = transportMode || '';
    invoice.ewayBillNo = ewayBillNo || '';
    invoice.invoiceDiscountType = invoiceDiscountType || 'NONE';
    invoice.invoiceDiscountValue = Number(invoiceDiscountValue || 0);
    invoice.grossAmount = computed.grossAmount;
    invoice.items = computed.items;
    invoice.hsnSummary = computed.hsnSummary;
    invoice.subtotal = computed.subtotal;
    invoice.totalDiscount = computed.totalDiscount;
    invoice.cgstTotal = computed.cgstTotal;
    invoice.sgstTotal = computed.sgstTotal;
    invoice.igstTotal = computed.igstTotal;
    invoice.totalTax = computed.totalTax;
    invoice.roundOff = computed.roundOff;
    invoice.grandTotal = computed.grandTotal;
    invoice.balanceDue = Math.max(0, round2(computed.grandTotal - Number(invoice.amountPaid || 0)));
    invoice.status =
      invoice.balanceDue <= 0 ? 'PAID' : invoice.amountPaid > 0 ? 'PARTIAL' : 'UNPAID';
    invoice.notes = notes;

    if (!Array.isArray(invoice.activities) || invoice.activities.length === 0) {
      invoice.activities = [
        {
          action: 'Invoice created',
          actorName: invoice.creatorName || 'Admin',
          note: `Generated ${invoice.invoiceNumber}`,
          timestamp: invoice.createdAt || invoice.invoiceDate,
        },
      ];
    }
    invoice.activities.push({
      action: 'Invoice edited',
      actorName: req.user?.name || 'Admin',
      note: `Updated total to ₹ ${computed.grandTotal.toLocaleString('en-IN')}`,
      timestamp: new Date(),
    });

    await invoice.save();
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/invoices/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    if (invoice.status !== 'CANCELLED') {
      for (const item of invoice.items || []) {
        await Product.updateOne(
          { _id: item.productId, companyId: req.companyId },
          { $inc: { stockQty: item.totalUnits } }
        );
      }
      if (invoice.balanceDue > 0) {
        await Shop.updateOne(
          { _id: invoice.shopId, companyId: req.companyId },
          { $inc: { currentBalance: -invoice.balanceDue } }
        );
      }
    }

    await Payment.deleteMany({ companyId: req.companyId, invoiceId: invoice._id });
    await StockLedger.deleteMany({ companyId: req.companyId, referenceId: invoice._id });
    await Invoice.deleteOne({ _id: invoice._id, companyId: req.companyId });

    res.json({ message: 'Invoice deleted successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
