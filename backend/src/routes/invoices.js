import express from 'express';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import Shop from '../models/Shop.js';
import StockLedger from '../models/StockLedger.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { createInvoiceAtomic } from '../services/invoiceService.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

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

// GET /api/invoices/:id
router.get('/:id', async (req, res, next) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId })
      .populate('shopId', 'name ownerName gstin phone address city stateCode stateName beatId')
      .populate('salesmanId', 'name employeeCode phone')
      .populate('vehicleId', 'vehicleNumber vehicleType driverName driverPhone')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code');

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    const payments = await Payment.find({ companyId: req.companyId, invoiceId: invoice._id }).sort({
      paymentDate: -1,
    });

    res.json({ invoice, payments, company: req.company });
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
    });

    const populated = await Invoice.findById(invoice._id)
      .populate('shopId', 'name gstin phone stateCode stateName')
      .populate('salesmanId', 'name employeeCode')
      .populate('vehicleId', 'vehicleNumber driverName')
      .populate('beatId', 'name areaCode')
      .populate('principalId', 'name code');

    res.status(201).json({ invoice: populated });
  } catch (err) {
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
