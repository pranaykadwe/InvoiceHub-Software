import express from 'express';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

const cleanOptionalId = (val) => (val && String(val).trim() !== '' ? val : null);

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const { search, principalId, status } = req.query;
    const query = { companyId: req.companyId };
    if (principalId) query.principalId = principalId;
    if (status === 'ACTIVE') query.isActive = true;
    else if (status === 'INACTIVE') query.isActive = false;

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { sku: regex }, { hsnCode: regex }];
    }

    const [products, principals] = await Promise.all([
      Product.find(query).populate('principalId', 'name code').sort({ name: 1 }),
      Principal.find({ companyId: req.companyId }).select('name code').sort({ name: 1 }),
    ]);

    res.json({ products, principals });
  } catch (err) {
    next(err);
  }
});

// POST /api/products/import — Bulk CSV/Excel upsert scoped to active company
router.post('/import', async (req, res, next) => {
  try {
    const rawRows = Array.isArray(req.body) ? req.body : req.body?.rows;
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ message: 'No product rows provided for import' });
    }

    const { default: StockLedger } = await import('../models/StockLedger.js');
    const [principals, existingProducts] = await Promise.all([
      Principal.find({ companyId: req.companyId }).sort({ createdAt: 1, name: 1 }),
      Product.find({ companyId: req.companyId }),
    ]);

    const defaultPrincipal = principals.find((p) => p.isActive !== false) || principals[0] || null;
    const bySku = new Map();
    const byName = new Map();
    for (const prod of existingProducts) {
      if (prod.sku) bySku.set(prod.sku.toUpperCase(), prod);
      if (prod.name) byName.set(prod.name.toLowerCase(), prod);
    }

    const allowedGstRates = new Set([0, 5, 12, 18, 28]);
    let imported = 0;
    let updated = 0;
    let skipped = 0;
    const errors = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const row = rawRows[i] || {};
      const sku = String(row.code ?? row.sku ?? '').trim().toUpperCase();
      const name = String(row.name ?? '').trim();
      const hsnCode = String(row.hsnCode ?? row.hsn ?? '').trim();
      const principalCode = String(row.principalCode ?? row.principal ?? '').trim();

      if (!sku || !name || !hsnCode) {
        skipped += 1;
        errors.push({ row: i + 1, reason: 'Missing code, name, or hsnCode' });
        continue;
      }

      const gstRaw = row.gstRate === '' || row.gstRate === undefined || row.gstRate === null ? 18 : Number(row.gstRate);
      if (!Number.isFinite(gstRaw) || !allowedGstRates.has(gstRaw)) {
        skipped += 1;
        errors.push({ row: i + 1, reason: `Invalid gstRate (${row.gstRate}); expected 0, 5, 12, 18, or 28` });
        continue;
      }

      const mrpNum = row.mrp === '' || row.mrp === undefined || row.mrp === null ? 0 : Number(row.mrp);
      const rateNum = row.rate === '' || row.rate === undefined || row.rate === null ? mrpNum : Number(row.rate);
      if (!Number.isFinite(mrpNum) || mrpNum < 0 || !Number.isFinite(rateNum) || rateNum < 0) {
        skipped += 1;
        errors.push({ row: i + 1, reason: 'Invalid MRP or rate' });
        continue;
      }

      const pcsRaw = row.pcsPerCase ?? row.unitsPerCase;
      const unitsPerCase =
        pcsRaw === '' || pcsRaw === undefined || pcsRaw === null
          ? 12
          : Math.max(1, Math.round(Number(pcsRaw) || 12));

      const hasStockCol =
        row.inStockPieces !== undefined && row.inStockPieces !== null && String(row.inStockPieces).trim() !== '';
      const stockNum = hasStockCol ? Math.max(0, Math.round(Number(row.inStockPieces) || 0)) : null;

      const matchedPrincipal = principalCode
        ? principals.find(
            (p) =>
              (p.code && p.code.toUpperCase() === principalCode.toUpperCase()) ||
              (p.name && p.name.toLowerCase() === principalCode.toLowerCase())
          ) || defaultPrincipal
        : defaultPrincipal;

      const existing = bySku.get(sku) || byName.get(name.toLowerCase());
      if (existing) {
        const skuOwner = bySku.get(sku);
        if (skuOwner && String(skuOwner._id) !== String(existing._id)) {
          skipped += 1;
          errors.push({ row: i + 1, reason: `SKU ${sku} belongs to another product` });
          continue;
        }

        const prevQty = Number(existing.stockQty || 0);
        existing.sku = sku;
        existing.name = name;
        existing.hsnCode = hsnCode;
        existing.mrp = mrpNum;
        existing.rate = rateNum;
        existing.gstRate = gstRaw;
        existing.unitsPerCase = unitsPerCase;
        if (matchedPrincipal) existing.principalId = matchedPrincipal._id;

        if (stockNum !== null && stockNum > 0) {
          existing.stockQty = stockNum;
          existing.stockTracked = true;
          const delta = stockNum - prevQty;
          if (delta !== 0) {
            await StockLedger.create({
              companyId: req.companyId,
              productId: existing._id,
              type: 'ADJUSTMENT',
              quantity: Math.abs(delta),
              quantityChange: delta,
              cases: Math.floor(Math.abs(delta) / unitsPerCase),
              looseUnits: Math.abs(delta) % unitsPerCase,
              balanceAfter: stockNum,
              referenceType: 'MANUAL',
              referenceNumber: 'CSV-IMPORT',
              remarks: 'Bulk CSV/Excel product import',
            });
          }
        }

        await existing.save();
        bySku.set(sku, existing);
        byName.set(name.toLowerCase(), existing);
        updated += 1;
      } else {
        const initialQty = stockNum !== null && stockNum > 0 ? stockNum : 0;
        const created = await Product.create({
          companyId: req.companyId,
          sku,
          name,
          hsnCode,
          mrp: mrpNum,
          rate: rateNum,
          gstRate: gstRaw,
          unitsPerCase,
          principalId: matchedPrincipal?._id || null,
          stockQty: initialQty,
          stockTracked: initialQty > 0 ? true : null,
          isActive: true,
        });

        if (initialQty > 0) {
          await StockLedger.create({
            companyId: req.companyId,
            productId: created._id,
            type: 'ADJUSTMENT',
            quantity: initialQty,
            quantityChange: initialQty,
            cases: Math.floor(initialQty / unitsPerCase),
            looseUnits: initialQty % unitsPerCase,
            balanceAfter: initialQty,
            referenceType: 'MANUAL',
            referenceNumber: 'CSV-IMPORT',
            remarks: 'Initial stock via bulk CSV/Excel import',
          });
        }

        bySku.set(sku, created);
        byName.set(name.toLowerCase(), created);
        imported += 1;
      }
    }

    res.json({ imported, updated, skipped, errors });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, companyId: req.companyId }).populate(
      'principalId',
      'name code'
    );
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// POST /api/products
router.post('/', async (req, res, next) => {
  try {
    const body = {
      ...req.body,
      companyId: req.companyId,
      principalId: cleanOptionalId(req.body.principalId),
    };
    const created = await Product.create(body);
    const product = await Product.findById(created._id).populate('principalId', 'name code');
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { companyId: _ignore, ...raw } = req.body;
    const safeBody = {
      ...raw,
      principalId: raw.principalId !== undefined ? cleanOptionalId(raw.principalId) : undefined,
    };
    if (safeBody.principalId === undefined) delete safeBody.principalId;

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: safeBody },
      { new: true, runValidators: true }
    ).populate('principalId', 'name code');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/products/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
    if (!deleted) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
