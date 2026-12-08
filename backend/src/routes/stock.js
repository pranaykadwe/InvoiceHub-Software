import express from 'express';
import Product from '../models/Product.js';
import StockLedger from '../models/StockLedger.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

// GET /api/stock
router.get('/', async (req, res, next) => {
  try {
    const { search, lowStockOnly } = req.query;
    const query = { companyId: req.companyId, isActive: true };
    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { sku: regex }, { hsnCode: regex }];
    }

    let products = await Product.find(query).populate('principalId', 'name code').sort({ name: 1 });

    if (lowStockOnly === 'true') {
      products = products.filter((p) => p.stockQty <= p.minStockLevel);
    }

    const enriched = products.map((p) => {
      const upc = p.unitsPerCase || 1;
      const cases = Math.floor(p.stockQty / upc);
      const looseUnits = p.stockQty % upc;
      const stockValue = Math.round(p.stockQty * (p.purchaseRate || p.rate) * 100) / 100;
      return {
        ...p.toObject(),
        cases,
        looseUnits,
        stockValue,
        isLowStock: p.stockQty <= p.minStockLevel,
      };
    });

    const totalStockValue = Math.round(enriched.reduce((sum, p) => sum + p.stockValue, 0) * 100) / 100;
    const totalUnits = enriched.reduce((sum, p) => sum + p.stockQty, 0);
    const lowStockCount = enriched.filter((p) => p.isLowStock).length;

    res.json({
      products: enriched,
      summary: { totalSkus: enriched.length, totalUnits, totalStockValue, lowStockCount },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/stock/ledger
router.get('/ledger', async (req, res, next) => {
  try {
    const { productId, type } = req.query;
    const query = { companyId: req.companyId };
    if (productId) query.productId = productId;
    if (type && type !== 'ALL') query.type = type;

    const entries = await StockLedger.find(query)
      .populate('productId', 'name sku hsnCode unitsPerCase')
      .sort({ date: -1, createdAt: -1 })
      .limit(100);

    res.json({ entries });
  } catch (err) {
    next(err);
  }
});

// GET /api/stock/inward
router.get('/inward', async (req, res, next) => {
  try {
    const { search } = req.query;
    const query = { companyId: req.companyId, type: 'INWARD' };
    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ referenceNumber: regex }, { supplierName: regex }, { remarks: regex }];
    }

    const entries = await StockLedger.find(query)
      .populate('productId', 'name sku hsnCode unitsPerCase unit')
      .sort({ date: -1, createdAt: -1 })
      .limit(150);

    res.json({ entries });
  } catch (err) {
    next(err);
  }
});

// POST /api/stock/inward
router.post('/inward', async (req, res, next) => {
  try {
    const { referenceNumber, supplierName, date, remarks, items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one inward stock item is required' });
    }

    const inwardDate = date ? new Date(date) : new Date();
    const results = [];

    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, companyId: req.companyId });
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${item.productId}` });
      }

      const cases = Math.max(0, Number(item.cases || 0));
      const looseUnits = Math.max(0, Number(item.looseUnits || 0));
      const totalUnits = cases * (product.unitsPerCase || 1) + looseUnits;
      if (totalUnits <= 0) {
        return res.status(400).json({ message: `Inward quantity must be > 0 for ${product.name}` });
      }

      const updateFields = { $inc: { stockQty: totalUnits } };
      if (item.purchaseRate !== undefined && item.purchaseRate !== '' && Number(item.purchaseRate) > 0) {
        updateFields.$set = { purchaseRate: Number(item.purchaseRate) };
      }

      const updatedProduct = await Product.findOneAndUpdate(
        { _id: product._id, companyId: req.companyId },
        updateFields,
        { new: true }
      );

      const ledgerEntry = await StockLedger.create({
        companyId: req.companyId,
        productId: product._id,
        type: 'INWARD',
        quantity: totalUnits,
        quantityChange: totalUnits,
        cases,
        looseUnits,
        balanceAfter: updatedProduct.stockQty,
        unitCost: Number(item.purchaseRate || product.purchaseRate || product.rate),
        referenceType: 'PURCHASE',
        referenceNumber: referenceNumber || `GRN-${Date.now().toString().slice(-5)}`,
        supplierName: supplierName || '',
        remarks: remarks || 'Purchase Stock Inward',
        date: inwardDate,
      });

      results.push({ product: updatedProduct, ledgerEntry });
    }

    res.status(201).json({ message: 'Stock inward recorded', results });
  } catch (err) {
    next(err);
  }
});

export default router;
