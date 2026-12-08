import express from 'express';
import Product from '../models/Product.js';
import SalesOrder from '../models/SalesOrder.js';
import Invoice from '../models/Invoice.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/notifications
router.get('/', async (req, res, next) => {
  try {
    const companyId = req.companyId;

    const [lowStockProducts, pendingOrders, unpaidInvoices] = await Promise.all([
      Product.find({
        companyId,
        isActive: true,
        $or: [
          { stockQty: { $lte: 10 } },
          { $expr: { $lte: ['$stockQty', '$minStockLevel'] } },
        ],
      })
        .select('name sku stockQty minStockLevel unitsPerCase updatedAt')
        .sort({ stockQty: 1 })
        .limit(10),
      SalesOrder.find({ companyId, status: 'PENDING' })
        .populate('shopId', 'name')
        .select('orderNumber orderDate totalAmount shopId createdAt')
        .sort({ orderDate: -1 })
        .limit(10),
      Invoice.find({
        companyId,
        balanceDue: { $gt: 0 },
        status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
      })
        .select('invoiceNumber shopName balanceDue grandTotal dueDate invoiceDate status')
        .sort({ dueDate: 1, invoiceDate: -1 })
        .limit(10),
    ]);

    const notifications = [];

    for (const prod of lowStockProducts) {
      const upc = prod.unitsPerCase || 1;
      const cases = Math.floor(prod.stockQty / upc);
      const loose = prod.stockQty % upc;
      notifications.push({
        id: `low-stock-${prod._id}-${prod.stockQty}`,
        category: 'LOW_STOCK',
        title: `Low Stock: ${prod.name}`,
        message: `Only ${prod.stockQty} units (${cases}C + ${loose}U) remaining in warehouse`,
        timestamp: prod.updatedAt || new Date(),
        route: '/stock',
      });
    }

    for (const ord of pendingOrders) {
      notifications.push({
        id: `pending-order-${ord._id}`,
        category: 'PENDING_ORDER',
        title: `Pending Order ${ord.orderNumber}`,
        message: `${ord.shopId?.name || 'Retailer'} · Est. ₹${Number(ord.totalAmount || 0).toLocaleString('en-IN')}`,
        timestamp: ord.orderDate || ord.createdAt,
        route: '/sales-orders',
      });
    }

    const now = new Date();
    for (const inv of unpaidInvoices) {
      const isOverdue = inv.status === 'OVERDUE' || (inv.dueDate && new Date(inv.dueDate) < now);
      notifications.push({
        id: `credit-${inv._id}-${inv.balanceDue}`,
        category: 'OVERDUE_CREDIT',
        title: `${isOverdue ? 'Overdue' : 'Unpaid'} Bill ${inv.invoiceNumber}`,
        message: `${inv.shopName} · Due ₹${Number(inv.balanceDue || 0).toLocaleString('en-IN')}`,
        timestamp: inv.dueDate || inv.invoiceDate,
        route: '/credit',
        isOverdue,
      });
    }

    res.json({
      notifications,
      unreadCount: notifications.length,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
