import express from 'express';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import StockLedger from '../models/StockLedger.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

const formatLedgerLabel = (entry) => {
  if (!entry) return '';
  if (entry.type === 'OUTWARD') {
    return entry.referenceNumber ? `Bill ${entry.referenceNumber}` : 'Bill deduction';
  }
  if (entry.type === 'INWARD') {
    return entry.referenceNumber ? `Inward ${entry.referenceNumber}` : 'Stock Inward';
  }
  if (entry.type === 'RETURN') {
    return entry.referenceNumber ? `Return ${entry.referenceNumber}` : 'Invoice cancelled';
  }
  return `Adjustment ${entry.remarks || 'Count correction'}`;
};

// GET /api/stock
router.get('/', async (req, res, next) => {
  try {
    const { search, principalId, status } = req.query;
    const query = { companyId: req.companyId, isActive: { $ne: false } };
    if (principalId && principalId !== 'ALL' && principalId !== 'undefined') {
      query.principalId = principalId;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { sku: regex }, { hsnCode: regex }];
    }

    const [products, principals, ledgerEntries] = await Promise.all([
      Product.find(query).populate('principalId', 'name code').sort({ name: 1 }),
      Principal.find({ companyId: req.companyId }).select('name code').sort({ name: 1 }),
      StockLedger.find({ companyId: req.companyId })
        .select('productId type referenceNumber remarks date createdAt quantityChange')
        .sort({ date: -1, createdAt: -1 }),
    ]);

    const latestByProduct = new Map();
    for (const entry of ledgerEntries) {
      const pid = entry.productId?.toString();
      if (pid && !latestByProduct.has(pid)) {
        latestByProduct.set(pid, entry);
      }
    }

    let enriched = products.map((p) => {
      const obj = p.toObject();
      const pid = obj._id.toString();
      const latest = latestByProduct.get(pid) || null;
      const upc = Math.max(1, Number(obj.unitsPerCase || 1));
      const qty = Math.max(0, Number(obj.stockQty || 0));
      const isTracked = obj.stockTracked === true || qty > 0 || Boolean(latest);
      const cases = Math.floor(qty / upc);
      const looseUnits = qty % upc;
      const saleValue = round2(qty * Number(obj.rate || 0));
      const stockValue = round2(qty * Number(obj.purchaseRate || obj.rate || 0));

      return {
        ...obj,
        isTracked,
        cases,
        looseUnits,
        saleValue,
        stockValue,
        isLowStock: isTracked && qty <= Number(obj.minStockLevel || 0),
        lastChange: latest
          ? {
              label: formatLedgerLabel(latest),
              type: latest.type,
              quantityChange: latest.quantityChange,
              date: latest.date || latest.createdAt,
              createdAt: latest.createdAt,
            }
          : null,
      };
    });

    const summary = {
      totalSkus: enriched.length,
      trackedCount: enriched.filter((p) => p.isTracked).length,
      outOfStockCount: enriched.filter((p) => p.isTracked && p.stockQty <= 0).length,
      untrackedCount: enriched.filter((p) => !p.isTracked).length,
      totalUnits: enriched.reduce((sum, p) => sum + p.stockQty, 0),
      totalSaleValue: round2(enriched.reduce((sum, p) => sum + p.saleValue, 0)),
      totalStockValue: round2(enriched.reduce((sum, p) => sum + p.stockValue, 0)),
      lowStockCount: enriched.filter((p) => p.isLowStock).length,
    };

    if (status === 'tracked') {
      enriched = enriched.filter((p) => p.isTracked);
    } else if (status === 'out') {
      enriched = enriched.filter((p) => p.isTracked && p.stockQty <= 0);
    } else if (status === 'untracked') {
      enriched = enriched.filter((p) => !p.isTracked);
    }

    res.json({
      products: enriched,
      principals,
      summary,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/stock/adjust
router.post('/adjust', async (req, res, next) => {
  try {
    const {
      productId,
      mode = 'SET', // 'SET' | 'ADD' | 'SUBTRACT'
      cases = 0,
      looseUnits = 0,
      reason = 'Count correction',
      date,
    } = req.body;

    if (!productId) {
      return res.status(400).json({ message: 'Product ID is required' });
    }

    const product = await Product.findOne({ _id: productId, companyId: req.companyId });
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const upc = Math.max(1, Number(product.unitsPerCase || 1));
    const inputCases = Math.max(0, Math.floor(Number(cases || 0)));
    const inputPcs = Math.max(0, Math.floor(Number(looseUnits || 0)));
    const deltaOrTargetUnits = inputCases * upc + inputPcs;
    const prevQty = Math.max(0, Number(product.stockQty || 0));

    let nextQty = prevQty;
    if (mode === 'ADD') {
      nextQty = prevQty + deltaOrTargetUnits;
    } else if (mode === 'SUBTRACT') {
      nextQty = Math.max(0, prevQty - deltaOrTargetUnits);
    } else {
      nextQty = deltaOrTargetUnits;
    }

    const quantityChange = nextQty - prevQty;
    const updatedProduct = await Product.findOneAndUpdate(
      { _id: product._id, companyId: req.companyId },
      { $set: { stockQty: nextQty, stockTracked: true } },
      { new: true }
    ).populate('principalId', 'name code');

    const ledgerEntry = await StockLedger.create({
      companyId: req.companyId,
      productId: product._id,
      type: 'ADJUSTMENT',
      quantity: Math.abs(quantityChange),
      quantityChange,
      cases: Math.floor(nextQty / upc),
      looseUnits: nextQty % upc,
      balanceAfter: nextQty,
      unitCost: Number(product.rate || 0),
      referenceType: 'MANUAL',
      referenceNumber: `ADJ-${Date.now().toString().slice(-5)}`,
      remarks: String(reason || 'Count correction').trim(),
      date: date ? new Date(date) : new Date(),
    });

    res.status(201).json({
      message: `Updated stock for ${product.name}`,
      product: updatedProduct,
      ledgerEntry,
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

      const updateFields = { $inc: { stockQty: totalUnits }, $set: { stockTracked: true } };
      if (item.purchaseRate !== undefined && item.purchaseRate !== '' && Number(item.purchaseRate) > 0) {
        updateFields.$set.purchaseRate = Number(item.purchaseRate);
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

// GET /api/stock/:productId/ledger
router.get('/:productId/ledger', async (req, res, next) => {
  try {
    const product = await Product.findOne({
      _id: req.params.productId,
      companyId: req.companyId,
    }).populate('principalId', 'name code');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const entries = await StockLedger.find({
      companyId: req.companyId,
      productId: product._id,
    }).sort({ date: -1, createdAt: -1 });

    res.json({ product, entries });
  } catch (err) {
    next(err);
  }
});

export default router;
