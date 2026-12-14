import express from 'express';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Shop from '../models/Shop.js';
import Salesman from '../models/Salesman.js';
import { authenticate, requireCompanyScope, protectWrites, paymentRoles } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);
router.use(protectWrites(paymentRoles));

const MODE_MAP = {
  Cash: 'Cash',
  Cheque: 'Cheque',
  Online: 'UPI',
  UPI: 'UPI',
  Bank: 'Bank',
};

// GET /api/credit (supports optional ?search=, ?salesmanId=, ?_company=)
router.get('/', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { search = '', salesmanId: filterSalesmanId = '' } = req.query;

    const [shops, openInvoices, salesmen] = await Promise.all([
      Shop.find({ companyId, isActive: true })
        .populate({
          path: 'beatId',
          select: 'name areaCode assignedSalesmanId',
          populate: { path: 'assignedSalesmanId', select: 'name' },
        })
        .sort({ name: 1 }),
      Invoice.find({
        companyId,
        balanceDue: { $gt: 0 },
        status: { $in: ['UNPAID', 'PENDING', 'PARTIAL', 'OVERDUE'] },
      })
        .populate('salesmanId', 'name')
        .select(
          'invoiceNumber invoiceDate dueDate shopId shopName salesmanId grandTotal amountPaid balanceDue status settledAt'
        )
        .sort({ invoiceDate: 1, createdAt: 1 }),
      Salesman.find({ companyId }).select('name').sort({ name: 1 }),
    ]);

    const invoicesByShop = new Map();
    for (const inv of openInvoices) {
      if (!inv.shopId) continue;
      const sid = inv.shopId.toString();
      if (!invoicesByShop.has(sid)) invoicesByShop.set(sid, []);
      invoicesByShop.get(sid).push(inv);
    }

    const nowMs = Date.now();
    let totalOutstanding = 0;
    let shopsOwingCount = 0;
    let overLimitCount = 0;
    let over30DaysCount = 0;

    let ledger = [];

    for (const shop of shops) {
      const pending = invoicesByShop.get(shop._id.toString()) || [];
      const outstanding = round2(pending.reduce((sum, inv) => sum + Number(inv.balanceDue || 0), 0));
      if (outstanding <= 0) continue;

      const oldest = pending[0];
      const oldestAgeDays = oldest
        ? Math.max(0, Math.floor((nowMs - new Date(oldest.invoiceDate).getTime()) / (1000 * 60 * 60 * 24)))
        : 0;
      const creditLimit = Number(shop.creditLimit || 0);
      const isOverLimit = creditLimit > 0 && outstanding > creditLimit;
      const isOver30Days = oldestAgeDays > 30;

      const beatSalesman = shop.beatId?.assignedSalesmanId || null;
      const fallbackInvSalesman = pending.find((i) => i.salesmanId)?.salesmanId || null;
      const resolvedSalesman = beatSalesman || fallbackInvSalesman;
      const resolvedSalesmanId = resolvedSalesman?._id?.toString() || 'UNASSIGNED';
      const resolvedSalesmanName = resolvedSalesman?.name || 'Unassigned';

      totalOutstanding = round2(totalOutstanding + outstanding);
      shopsOwingCount += 1;
      if (isOverLimit) overLimitCount += 1;
      if (isOver30Days) over30DaysCount += 1;

      ledger.push({
        _id: shop._id,
        shopId: shop._id,
        name: shop.name,
        shopName: shop.name,
        partyCode: shop.partyCode || '',
        phone: shop.phone || '',
        gstin: shop.gstin || '',
        beatName: shop.beatId?.name || 'Direct',
        salesmanId: resolvedSalesmanId,
        salesmanName: resolvedSalesmanName,
        creditLimit,
        outstanding,
        outstandingAmount: outstanding,
        unpaidBillsCount: pending.length,
        oldestBillDate: oldest?.invoiceDate || null,
        oldestAgeDays,
        oldestBillDays: oldestAgeDays,
        isOverLimit,
        isOver30Days,
        pendingInvoices: pending,
        bills: pending,
      });
    }

    if (filterSalesmanId && filterSalesmanId !== 'ALL') {
      ledger = ledger.filter((s) => s.salesmanId === filterSalesmanId);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      ledger = ledger.filter(
        (s) =>
          (s.shopName || '').toLowerCase().includes(q) ||
          (s.partyCode || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q)
      );
    }

    ledger.sort((a, b) => b.outstanding - a.outstanding);

    res.json({
      totalOutstanding,
      shopsOwingCount,
      overLimitCount,
      over30DaysCount,
      kpis: {
        totalOutstanding,
        shopsOwing: shopsOwingCount,
        shopsOwingCount,
        overCreditLimit: overLimitCount,
        overLimitCount,
        owingOver30Days: over30DaysCount,
        over30DaysCount,
      },
      shops: ledger,
      salesmen,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/credit/:shopId/receive-payment (FIFO clearance — oldest bills first)
router.post('/:shopId/receive-payment', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { shopId } = req.params;
    const { amount, mode = 'Cash', date, paymentDate, notes = '' } = req.body;

    const payTotal = round2(Number(amount));
    const resolvedMode = MODE_MAP[mode];

    if (!Number.isFinite(payTotal) || payTotal <= 0) {
      return res.status(400).json({ message: 'Please enter a valid positive payment amount' });
    }
    if (!resolvedMode) {
      return res.status(400).json({ message: `Invalid payment mode: ${mode}` });
    }

    const shop = await Shop.findOne({ _id: shopId, companyId });
    if (!shop) {
      return res.status(404).json({ message: 'Shop not found' });
    }

    // Fetch open bills oldest-first for FIFO clearance
    const openInvoices = await Invoice.find({
      companyId,
      shopId: shop._id,
      balanceDue: { $gt: 0 },
      status: { $in: ['UNPAID', 'PENDING', 'PARTIAL', 'OVERDUE'] },
    }).sort({ invoiceDate: 1, createdAt: 1 });

    if (openInvoices.length === 0) {
      return res.status(400).json({ message: `${shop.name} has no unpaid bills to settle` });
    }

    const totalOpenDue = round2(openInvoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0));
    if (payTotal > round2(totalOpenDue)) {
      return res.status(400).json({
        message: `Received amount (₹${payTotal}) exceeds total unpaid credit (₹${totalOpenDue})`,
      });
    }

    let remaining = payTotal;
    let payCount = await Payment.countDocuments({ companyId });
    const payDateObj = paymentDate || date ? new Date(paymentDate || date) : new Date();
    const clearedBills = [];
    const receipts = [];

    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const due = round2(inv.balanceDue);
      const allocated = round2(Math.min(remaining, due));
      if (allocated <= 0) continue;

      payCount += 1;
      const receiptNumber = `RCP-${String(1000 + payCount).padStart(4, '0')}`;
      await Payment.create({
        companyId,
        receiptNumber,
        paymentDate: payDateObj,
        shopId: shop._id,
        invoiceId: inv._id,
        amount: allocated,
        mode: resolvedMode,
        notes: notes || `FIFO credit payment (${mode})`,
        recordedBy: req.user._id,
      });

      const newAmountPaid = round2(inv.amountPaid + allocated);
      const newBalanceDue = Math.max(0, round2(inv.grandTotal - newAmountPaid));
      inv.amountPaid = newAmountPaid;
      inv.balanceDue = newBalanceDue;
      inv.status = newBalanceDue <= 0 ? 'PAID' : 'PARTIAL';
      if (!inv.settledAt) inv.settledAt = payDateObj;
      await inv.save();

      receipts.push(receiptNumber);
      clearedBills.push({
        invoiceId: inv._id,
        invoiceNumber: inv.invoiceNumber,
        allocated,
        balanceDue: inv.balanceDue,
        status: inv.status,
      });

      remaining = round2(remaining - allocated);
    }

    await Shop.updateOne(
      { _id: shop._id, companyId },
      { $inc: { currentBalance: -payTotal } }
    );

    res.status(201).json({
      message: `Received ₹${payTotal} from ${shop.name} across ${clearedBills.length} bill${
        clearedBills.length === 1 ? '' : 's'
      } (oldest first).`,
      totalReceived: payTotal,
      clearedBills,
      receipts,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
