import express from 'express';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { createInvoiceAtomic } from '../services/invoiceService.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/invoices
router.get('/', async (req, res, next) => {
  try {
    const { status, shopId, startDate, endDate, search } = req.query;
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

    if (shopId) {
      query.shopId = shopId;
    }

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

    const invoices = await Invoice.find(query)
      .populate('shopId', 'name gstin phone stateCode stateName beatId')
      .populate('salesmanId', 'name employeeCode')
      .populate('vehicleId', 'vehicleNumber vehicleType driverName')
      .sort({ invoiceDate: -1, createdAt: -1 });

    res.json({ invoices });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id
router.get('/:id', async (req, res, next) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId })
      .populate('shopId', 'name ownerName gstin phone address city stateCode stateName beatId')
      .populate('salesmanId', 'name code phone')
      .populate('vehicleId', 'vehicleNumber model driverName driverPhone')
      .populate('beatId', 'name code area');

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
      .populate('salesmanId', 'name code')
      .populate('vehicleId', 'vehicleNumber driverName');

    res.status(201).json({ invoice: populated });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ message: err.message });
    }
    next(err);
  }
});

export default router;
