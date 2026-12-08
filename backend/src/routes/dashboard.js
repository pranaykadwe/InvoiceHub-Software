import express from 'express';
import Invoice from '../models/Invoice.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import SalesOrder from '../models/SalesOrder.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/dashboard
router.get('/', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const now = new Date();

    const [
      totalInvoices,
      activeShops,
      totalProducts,
      pendingOrders,
      invoices,
      lowStockProducts,
    ] = await Promise.all([
      Invoice.countDocuments({ companyId }),
      Shop.countDocuments({ companyId, isActive: true }),
      Product.countDocuments({ companyId, isActive: true }),
      SalesOrder.countDocuments({ companyId, status: 'PENDING' }),
      Invoice.find({ companyId })
        .select('invoiceNumber invoiceDate dueDate shopName grandTotal amountPaid balanceDue status supplyType')
        .sort({ invoiceDate: -1 }),
      Product.find({ companyId, isActive: true, $expr: { $lte: ['$stockQty', '$minStockLevel'] } })
        .select('name sku stockQty minStockLevel unitsPerCase')
        .limit(5),
    ]);

    let salesValue = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;

    let paidCount = 0;
    let partialCount = 0;
    let overdueCount = 0;

    for (const inv of invoices) {
      salesValue += inv.grandTotal || 0;
      totalCollected += inv.amountPaid || 0;
      totalOutstanding += inv.balanceDue || 0;

      const isOverdue =
        inv.status === 'OVERDUE' ||
        ((inv.status === 'UNPAID' || inv.status === 'PARTIAL') &&
          inv.dueDate &&
          new Date(inv.dueDate) < now);

      if (inv.status === 'PAID') {
        paidCount += 1;
      } else if (isOverdue) {
        overdueCount += 1;
      } else if (inv.status === 'PARTIAL') {
        partialCount += 1;
      } else {
        // Unpaid not yet overdue still counts toward pending/overdue or partial bucket;
        // let's also expose unpaidCount while grouping cleanly for donut chart
        overdueCount += 1;
      }
    }

    // Build last 6 months trend
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const trendMap = new Map();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      trendMap.set(key, {
        key,
        label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        shortLabel: monthNames[d.getMonth()],
        amount: 0,
        count: 0,
      });
    }

    for (const inv of invoices) {
      const d = new Date(inv.invoiceDate);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (trendMap.has(key)) {
        const entry = trendMap.get(key);
        entry.amount = Math.round((entry.amount + (inv.grandTotal || 0)) * 100) / 100;
        entry.count += 1;
      }
    }

    res.json({
      kpis: {
        totalInvoices,
        salesValue: Math.round(salesValue * 100) / 100,
        activeShops,
        totalProducts,
        totalCollected: Math.round(totalCollected * 100) / 100,
        totalOutstanding: Math.round(totalOutstanding * 100) / 100,
        pendingOrders,
      },
      invoiceTrend: Array.from(trendMap.values()),
      invoiceStatus: [
        { label: 'Paid', count: paidCount, color: '#10B981' },
        { label: 'Partial', count: partialCount, color: '#F59E0B' },
        { label: 'Overdue', count: overdueCount, color: '#7F1D2E' },
      ],
      recentInvoices: invoices.slice(0, 6),
      lowStockProducts,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
