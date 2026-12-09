import express from 'express';
import Shop from '../models/Shop.js';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/clients & /api/shops
router.get('/', async (req, res, next) => {
  try {
    const { search, beatId } = req.query;
    const query = { companyId: req.companyId };
    if (beatId) query.beatId = beatId;
    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { name: regex },
        { partyCode: regex },
        { gstin: regex },
        { phone: regex },
        { city: regex },
      ];
    }

    const [rawShops, invoiceAgg] = await Promise.all([
      Shop.find(query)
        .populate({
          path: 'beatId',
          select: 'name areaCode assignedSalesmanId',
          populate: { path: 'assignedSalesmanId', select: 'name' },
        })
        .populate('salesmanId', 'name')
        .sort({ name: 1 }),
      Invoice.aggregate([
        { $match: { companyId: req.companyId, status: { $nin: ['CANCELLED', 'DRAFT'] } } },
        {
          $group: {
            _id: '$shopId',
            totalInvoices: { $sum: 1 },
            totalBilled: { $sum: '$grandTotal' },
          },
        },
      ]),
    ]);

    const aggMap = new Map(
      invoiceAgg.map((row) => [
        String(row._id),
        {
          totalInvoices: Number(row.totalInvoices || 0),
          totalBilled: round2(Number(row.totalBilled || 0)),
        },
      ])
    );

    const shops = rawShops.map((shop) => {
      const obj = shop.toObject();
      const stats = aggMap.get(obj._id.toString()) || { totalInvoices: 0, totalBilled: 0 };
      const resolvedSalesman = obj.salesmanId || obj.beatId?.assignedSalesmanId || null;
      return {
        ...obj,
        totalInvoices: stats.totalInvoices,
        totalBilled: stats.totalBilled,
        resolvedSalesmanId: resolvedSalesman?._id?.toString() || 'UNASSIGNED',
        salesmanName: resolvedSalesman?.name || 'Unassigned',
      };
    });

    res.json({ shops });
  } catch (err) {
    next(err);
  }
});

// GET /api/clients/:id & /api/shops/:id
router.get('/:id', async (req, res, next) => {
  try {
    const shop = await Shop.findOne({ _id: req.params.id, companyId: req.companyId })
      .populate({
        path: 'beatId',
        select: 'name areaCode assignedSalesmanId',
        populate: { path: 'assignedSalesmanId', select: 'name' },
      })
      .populate('salesmanId', 'name');
    if (!shop) {
      return res.status(404).json({ message: 'Shop not found' });
    }
    res.json({ shop });
  } catch (err) {
    next(err);
  }
});

// POST /api/clients & /api/shops
router.post('/', async (req, res, next) => {
  try {
    const shop = await Shop.create({
      ...req.body,
      companyId: req.companyId,
    });
    const populated = await Shop.findById(shop._id)
      .populate({
        path: 'beatId',
        select: 'name areaCode assignedSalesmanId',
        populate: { path: 'assignedSalesmanId', select: 'name' },
      })
      .populate('salesmanId', 'name');
    res.status(201).json({ shop: populated });
  } catch (err) {
    next(err);
  }
});

// PUT /api/clients/:id & /api/shops/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { companyId: _ignore, currentBalance: _ignoreBal, ...safeBody } = req.body;
    const shop = await Shop.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: safeBody },
      { new: true, runValidators: true }
    )
      .populate({
        path: 'beatId',
        select: 'name areaCode assignedSalesmanId',
        populate: { path: 'assignedSalesmanId', select: 'name' },
      })
      .populate('salesmanId', 'name');

    if (!shop) {
      return res.status(404).json({ message: 'Shop not found' });
    }
    res.json({ shop });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/clients/:id & /api/shops/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const invoiceCount = await Invoice.countDocuments({ companyId: req.companyId, shopId: req.params.id });
    if (invoiceCount > 0) {
      await Shop.updateOne({ _id: req.params.id, companyId: req.companyId }, { $set: { isActive: false } });
      return res.json({ message: 'Shop archived (marked Inactive) because it has existing invoices', archived: true });
    }
    await Shop.deleteOne({ _id: req.params.id, companyId: req.companyId });
    res.json({ message: 'Shop deleted', archived: false });
  } catch (err) {
    next(err);
  }
});

// GET /api/clients/:id/ledger & /api/shops/:id/ledger
router.get('/:id/ledger', async (req, res, next) => {
  try {
    const shop = await Shop.findOne({ _id: req.params.id, companyId: req.companyId }).populate(
      'beatId',
      'name code'
    );
    if (!shop) {
      return res.status(404).json({ message: 'Shop not found' });
    }

    const [invoices, payments] = await Promise.all([
      Invoice.find({ companyId: req.companyId, shopId: shop._id }).sort({ invoiceDate: -1 }),
      Payment.find({ companyId: req.companyId, shopId: shop._id })
        .populate('invoiceId', 'invoiceNumber')
        .sort({ paymentDate: -1 }),
    ]);

    const entries = [
      ...invoices.map((inv) => ({
        date: inv.invoiceDate,
        type: 'INVOICE',
        reference: inv.invoiceNumber,
        debit: inv.grandTotal,
        credit: 0,
        status: inv.status,
        id: inv._id,
      })),
      ...payments.map((pay) => ({
        date: pay.paymentDate,
        type: 'PAYMENT',
        reference: `${pay.receiptNumber} (${pay.mode})`,
        debit: 0,
        credit: pay.amount,
        invoiceRef: pay.invoiceId?.invoiceNumber || '',
        id: pay._id,
      })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({ shop, entries, invoices, payments });
  } catch (err) {
    next(err);
  }
});

export default router;
