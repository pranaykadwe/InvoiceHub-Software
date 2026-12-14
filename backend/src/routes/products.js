import { parsePagination, paginationMeta } from '../utils/pagination.js';
import express from 'express';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import { recordOpeningStock } from '../services/openingStock.js';
import { authenticate, requireCompanyScope, protectWrites, inventoryRoles } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);
router.use(protectWrites(inventoryRoles));

const cleanOptionalId = (val) => (val && String(val).trim() !== '' ? val : null);

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const { search, principalId, status, sortBy = 'name', sortDir = 'asc' } = req.query;
    const pagination = parsePagination(req.query);
    const query = { companyId: req.companyId };
    if (principalId) query.principalId = principalId;
    if (status === 'ACTIVE') query.isActive = true;
    else if (status === 'INACTIVE') query.isActive = false;

    if (search !== undefined && (typeof search !== 'string' || search.length > 200)) {
      return res.status(400).json({ message: 'Search must be text of at most 200 characters.' });
    }
    if (search && search.trim()) {
      const literal = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(literal, 'i');
      query.$or = [{ name: regex }, { sku: regex }, { hsnCode: regex }];
    }

    const allowedSort = { name: 'name', sku: 'sku', mrp: 'mrp', rate: 'rate', status: 'isActive' };
    if (!Object.hasOwn(allowedSort, sortBy) || !['asc', 'desc'].includes(sortDir)) {
      return res.status(400).json({ message: 'Invalid product sort.' });
    }
    // Active comes first in ascending status order, matching the existing screen.
    const direction = (sortDir === 'asc' ? 1 : -1) * (sortBy === 'status' ? -1 : 1);
    let productQuery = Product.find(query).populate('principalId', 'name code').sort({ [allowedSort[sortBy]]: direction, _id: 1 });
    if (pagination) productQuery = productQuery.skip(pagination.offset).limit(pagination.pageSize);
    const [products, principals, total, allCount, inactiveCount] = await Promise.all([
      productQuery,
      Principal.find({ companyId: req.companyId }).select('name code').sort({ name: 1 }),
      pagination ? Product.countDocuments(query) : Promise.resolve(null),
      pagination ? Product.countDocuments({ companyId: req.companyId }) : Promise.resolve(null),
      pagination ? Product.countDocuments({ companyId: req.companyId, isActive: false }) : Promise.resolve(null),
    ]);

    res.json({ products, principals, ...(pagination ? {
      pagination: paginationMeta(pagination, total),
      stats: { totalCount: allCount, activeCount: allCount - inactiveCount, inactiveCount, principalsCount: principals.length },
    } : {}) });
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
    await recordOpeningStock(created, req.companyId);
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
    const current = await Product.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!current) return res.status(404).json({ message: 'Product not found' });
    if ((raw.stockQty !== undefined && Number(raw.stockQty) !== Number(current.stockQty || 0)) ||
        (raw.stockTracked !== undefined && raw.stockTracked !== current.stockTracked)) {
      return res.status(409).json({ message: 'Use a stock adjustment or stock inward to change inventory.' });
    }
    delete raw.stockQty;
    delete raw.stockTracked;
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
    const deleted = await Product.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: { isActive: false } }, { new: true, runValidators: true }
    );
    if (!deleted) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ message: 'Product archived successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
