import express from 'express';
import Payment from '../models/Payment.js';
import Invoice from '../models/Invoice.js';
import Shop from '../models/Shop.js';
import { authenticate, requireCompanyScope, protectWrites, paymentRoles } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);
router.use(protectWrites(paymentRoles));

// GET /api/payments
router.get('/', async (req, res, next) => {
  try {
    const { shopId, mode } = req.query;
    const query = { companyId: req.companyId };
    if (shopId) query.shopId = shopId;
    if (mode) query.mode = mode;

    const payments = await Payment.find(query)
      .populate('shopId', 'name phone')
      .populate('invoiceId', 'invoiceNumber grandTotal amountPaid balanceDue status')
      .sort({ paymentDate: -1, createdAt: -1 });

    res.json({ payments });
  } catch (err) {
    next(err);
  }
});

// GET /api/payments/credit-summary
router.get('/credit-summary', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const [shops, invoices, recentPayments] = await Promise.all([
      Shop.find({ companyId, isActive: true }).populate('beatId', 'name code').sort({ currentBalance: -1 }),
      Invoice.find({ companyId, status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] } })
        .select('invoiceNumber invoiceDate dueDate shopId shopName grandTotal amountPaid balanceDue status')
        .sort({ invoiceDate: 1 }),
      Payment.find({ companyId })
        .populate('shopId', 'name')
        .populate('invoiceId', 'invoiceNumber')
        .sort({ paymentDate: -1 })
        .limit(20),
    ]);

    const invoicesByShop = new Map();
    for (const inv of invoices) {
      const sid = inv.shopId.toString();
      if (!invoicesByShop.has(sid)) invoicesByShop.set(sid, []);
      invoicesByShop.get(sid).push(inv);
    }

    const shopTrackers = shops.map((shop) => {
      const pendingInvoices = invoicesByShop.get(shop._id.toString()) || [];
      const totalBilledPending = round2(pendingInvoices.reduce((acc, i) => acc + i.grandTotal, 0));
      const totalPaidPending = round2(pendingInvoices.reduce((acc, i) => acc + i.amountPaid, 0));
      const totalDue = round2(pendingInvoices.reduce((acc, i) => acc + i.balanceDue, 0));

      return {
        _id: shop._id,
        name: shop.name,
        ownerName: shop.ownerName,
        phone: shop.phone,
        gstin: shop.gstin,
        beat: shop.beatId,
        creditLimit: shop.creditLimit,
        currentBalance: round2(shop.currentBalance),
        pendingInvoiceCount: pendingInvoices.length,
        totalBilledPending,
        totalPaidPending,
        totalDue,
        pendingInvoices,
      };
    });

    res.json({
      shopTrackers,
      openInvoices: invoices,
      recentPayments,
      totals: {
        totalOutstanding: round2(shops.reduce((sum, s) => sum + Math.max(0, s.currentBalance), 0)),
        shopsWithBalance: shops.filter((s) => s.currentBalance > 0).length,
        openInvoicesCount: invoices.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

const VALID_MODES = new Set(['Cash', 'UPI', 'Bank', 'Cheque']);

/**
 * Applies a validated payment against an invoice, creates a receipt, and reduces Shop.currentBalance.
 */
const applyInvoicePayment = async ({
  companyId,
  userId,
  invoice,
  payAmount,
  mode,
  paymentDate,
  referenceNumber = '',
  notes = '',
  receiptNumber,
}) => {
  const newAmountPaid = round2(invoice.amountPaid + payAmount);
  const newBalanceDue = Math.max(0, round2(invoice.grandTotal - newAmountPaid));
  let newStatus = 'UNPAID';
  if (newBalanceDue <= 0) {
    newStatus = 'PAID';
  } else if (newAmountPaid > 0) {
    newStatus = 'PARTIAL';
  }

  const payment = await Payment.create({
    companyId,
    receiptNumber,
    paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
    shopId: invoice.shopId,
    invoiceId: invoice._id,
    amount: payAmount,
    mode,
    referenceNumber,
    notes,
    recordedBy: userId,
  });

  invoice.amountPaid = newAmountPaid;
  invoice.balanceDue = newBalanceDue;
  invoice.status = newStatus;
  await invoice.save();

  await Shop.updateOne(
    { _id: invoice.shopId, companyId },
    { $inc: { currentBalance: -payAmount } }
  );

  return { payment, invoice };
};

// POST /api/payments
router.post('/', async (req, res, next) => {
  try {
    const { invoiceId, amount, mode, paymentDate, referenceNumber, notes } = req.body;
    const payAmount = round2(Number(amount));

    if (!invoiceId || !Number.isFinite(payAmount) || payAmount <= 0 || !VALID_MODES.has(mode)) {
      return res.status(400).json({ message: 'Invoice ID, positive amount, and valid payment mode are required' });
    }

    const invoice = await Invoice.findOne({ _id: invoiceId, companyId: req.companyId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    if (invoice.status === 'CANCELLED') {
      return res.status(409).json({ message: 'Cannot record payment on a cancelled invoice' });
    }

    if (payAmount > round2(invoice.balanceDue)) {
      return res.status(400).json({
        message: `Payment amount (₹${payAmount}) cannot exceed balance due (₹${invoice.balanceDue})`,
      });
    }

    const count = await Payment.countDocuments({ companyId: req.companyId });
    const receiptNumber = `RCP-${String(1001 + count).padStart(4, '0')}`;

    const { payment } = await applyInvoicePayment({
      companyId: req.companyId,
      userId: req.user._id,
      invoice,
      payAmount,
      mode,
      paymentDate,
      referenceNumber: referenceNumber || '',
      notes: notes || '',
      receiptNumber,
    });

    const populatedPayment = await Payment.findById(payment._id)
      .populate('shopId', 'name currentBalance')
      .populate('invoiceId', 'invoiceNumber grandTotal amountPaid balanceDue status');

    res.status(201).json({ payment: populatedPayment, invoice });
  } catch (err) {
    next(err);
  }
});

// POST /api/payments/bulk-settle
router.post('/bulk-settle', async (req, res, next) => {
  try {
    const { paymentDate, settlements } = req.body;
    if (!Array.isArray(settlements) || settlements.length === 0) {
      return res.status(400).json({ message: 'At least one bill settlement entry is required' });
    }

    // Validate all rows before mutating database
    const invoiceIds = settlements.map((s) => s.invoiceId);
    if (new Set(invoiceIds.map(String)).size !== invoiceIds.length) {
      return res.status(400).json({ message: 'An invoice may appear only once in a settlement.' });
    }
    const invoices = await Invoice.find({ _id: { $in: invoiceIds }, companyId: req.companyId });
    const invoiceMap = new Map(invoices.map((inv) => [inv._id.toString(), inv]));

    const prepared = [];
    for (const row of settlements) {
      const payAmount = round2(Number(row.amount));
      if (!row.invoiceId || !Number.isFinite(payAmount) || payAmount <= 0 || !VALID_MODES.has(row.mode)) {
        return res.status(400).json({ message: 'Each settlement requires a positive amount and valid payment mode' });
      }
      const inv = invoiceMap.get(String(row.invoiceId));
      if (!inv) {
        return res.status(404).json({ message: `Invoice not found: ${row.invoiceId}` });
      }
      if (inv.status === 'CANCELLED') {
        return res.status(409).json({ message: 'Cannot record payment on a cancelled invoice' });
      }
      if (payAmount > round2(inv.balanceDue)) {
        return res.status(400).json({
          message: `Amount (₹${payAmount}) exceeds balance due (₹${inv.balanceDue}) for ${inv.invoiceNumber}`,
        });
      }
      prepared.push({
        invoice: inv,
        payAmount,
        mode: row.mode,
        referenceNumber: row.referenceNumber || '',
        notes: row.notes || 'End-of-day route settlement',
      });
    }

    let baseCount = await Payment.countDocuments({ companyId: req.companyId });
    const settled = [];
    for (const item of prepared) {
      baseCount += 1;
      const receiptNumber = `RCP-${String(1000 + baseCount).padStart(4, '0')}`;
      const result = await applyInvoicePayment({
        companyId: req.companyId,
        userId: req.user._id,
        invoice: item.invoice,
        payAmount: item.payAmount,
        mode: item.mode,
        paymentDate,
        referenceNumber: item.referenceNumber,
        notes: item.notes,
        receiptNumber,
      });
      settled.push({
        invoiceId: result.invoice._id,
        invoiceNumber: result.invoice.invoiceNumber,
        receiptNumber,
        amountPaid: result.invoice.amountPaid,
        balanceDue: result.invoice.balanceDue,
        status: result.invoice.status,
      });
    }

    res.status(201).json({
      message: `Settled ${settled.length} bill(s) successfully`,
      settled,
      totalCollected: round2(prepared.reduce((sum, p) => sum + p.payAmount, 0)),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
