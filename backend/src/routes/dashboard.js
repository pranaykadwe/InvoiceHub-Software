import express from 'express';
import Invoice from '../models/Invoice.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import SalesOrder from '../models/SalesOrder.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/dashboard
router.get('/', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const now = new Date();
    const { startDate, endDate } = req.query;

    const invoiceFilter = { companyId };
    if (startDate || endDate) {
      invoiceFilter.invoiceDate = {};
      if (startDate) {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        invoiceFilter.invoiceDate.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        invoiceFilter.invoiceDate.$lte = e;
      }
    }

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const [
      activeShops,
      totalProducts,
      pendingOrders,
      allInvoicesForTrend,
      periodInvoices,
      products,
      principals,
      lowStockProducts,
    ] = await Promise.all([
      Shop.countDocuments({ companyId, isActive: true }),
      Product.countDocuments({ companyId, isActive: true }),
      SalesOrder.countDocuments({ companyId, status: 'PENDING' }),
      Invoice.find({ companyId })
        .select('invoiceDate grandTotal')
        .sort({ invoiceDate: -1 }),
      Invoice.find(invoiceFilter)
        .select(
          'invoiceNumber invoiceDate dueDate shopId shopName grandTotal amountPaid balanceDue status supplyType items'
        )
        .sort({ invoiceDate: -1, createdAt: -1 }),
      Product.find({ companyId }).select('principalId'),
      Principal.find({ companyId }).select('name'),
      Product.find({ companyId, isActive: true, $expr: { $lte: ['$stockQty', '$minStockLevel'] } })
        .select('name sku stockQty minStockLevel unitsPerCase')
        .limit(5),
    ]);

    const principalMap = new Map(principals.map((p) => [p._id.toString(), p.name]));
    const productPrincipalMap = new Map(
      products.map((p) => [p._id.toString(), p.principalId ? principalMap.get(p.principalId.toString()) || null : null])
    );

    let salesValue = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    let todayInvoicesCount = 0;
    let todaySalesValue = 0;

    let paidCount = 0;
    let pendingCount = 0;
    let overdueCount = 0;
    let cancelledCount = 0;
    let draftCount = 0;

    const shopAggMap = new Map();

    for (const inv of periodInvoices) {
      const invDate = new Date(inv.invoiceDate);
      if (inv.status === 'CANCELLED') {
        cancelledCount += 1;
        continue;
      }
      if (inv.status === 'DRAFT') {
        draftCount += 1;
        continue;
      }

      salesValue += inv.grandTotal || 0;
      totalCollected += inv.amountPaid || 0;
      totalOutstanding += inv.balanceDue || 0;

      if (invDate >= startOfToday && invDate <= endOfToday) {
        todayInvoicesCount += 1;
        todaySalesValue += inv.grandTotal || 0;
      }

      const isOverdue =
        inv.status === 'OVERDUE' ||
        ((inv.status === 'UNPAID' || inv.status === 'PARTIAL') &&
          inv.dueDate &&
          new Date(inv.dueDate) < now);

      if (inv.status === 'PAID') {
        paidCount += 1;
      } else if (isOverdue) {
        overdueCount += 1;
      } else {
        pendingCount += 1;
      }

      if (inv.shopId) {
        const sid = inv.shopId.toString();
        const existingShop = shopAggMap.get(sid) || {
          shopId: sid,
          shopName: inv.shopName,
          invoiceCount: 0,
          salesValue: 0,
        };
        existingShop.invoiceCount += 1;
        existingShop.salesValue = Math.round((existingShop.salesValue + (inv.grandTotal || 0)) * 100) / 100;
        shopAggMap.set(sid, existingShop);
      }
    }

    // Build last 6 months trend from all company invoices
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

    for (const inv of allInvoicesForTrend) {
      const d = new Date(inv.invoiceDate);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (trendMap.has(key)) {
        const entry = trendMap.get(key);
        entry.amount = Math.round((entry.amount + (inv.grandTotal || 0)) * 100) / 100;
        entry.count += 1;
      }
    }

    const recentInvoices = periodInvoices.slice(0, 6).map((inv) => {
      const firstItemProdId = inv.items?.[0]?.productId?.toString();
      const principalName = firstItemProdId ? productPrincipalMap.get(firstItemProdId) || '—' : '—';
      const obj = inv.toObject();
      delete obj.items;
      return {
        ...obj,
        principalName,
      };
    });

    const topShops = Array.from(shopAggMap.values())
      .sort((a, b) => b.salesValue - a.salesValue)
      .slice(0, 5);

    res.json({
      kpis: {
        totalInvoices: periodInvoices.length,
        salesValue: Math.round(salesValue * 100) / 100,
        activeShops,
        totalProducts,
        todayInvoicesCount,
        todaySalesValue: Math.round(todaySalesValue * 100) / 100,
        totalCollected: Math.round(totalCollected * 100) / 100,
        totalOutstanding: Math.round(totalOutstanding * 100) / 100,
        pendingOrders,
      },
      invoiceTrend: Array.from(trendMap.values()),
      invoiceStatus: [
        { label: 'Paid', count: paidCount, color: '#10B981' },
        { label: 'Pending', count: pendingCount, color: '#F59E0B' },
        { label: 'Overdue', count: overdueCount, color: '#8B1D24' },
        { label: 'Cancelled', count: cancelledCount, color: '#94A3B8' },
        { label: 'Draft', count: draftCount, color: '#CBD5E1' },
      ],
      recentInvoices,
      topShops,
      lowStockProducts,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
