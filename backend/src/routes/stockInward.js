import express from 'express';
import mongoose from 'mongoose';
import StockInward from '../models/StockInward.js';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import StockLedger from '../models/StockLedger.js';
import { authenticate, requireCompanyScope, protectWrites, inventoryRoles } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);
router.use(protectWrites(inventoryRoles));

// GET /api/stock-inward
router.get('/', async (req, res, next) => {
  try {
    const { startDate, endDate, principalId, productId, search } = req.query;
    const query = { companyId: req.companyId };

    if (principalId && mongoose.Types.ObjectId.isValid(principalId)) {
      query.principalId = principalId;
    }

    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      query['items.productId'] = productId;
    }

    if (startDate || endDate) {
      query.inwardDate = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.inwardDate.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.inwardDate.$lte = end;
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { inwardNumber: regex },
        { supplierInvoiceNumber: regex },
        { supplierName: regex },
        { remarks: regex },
      ];
    }

    const entries = await StockInward.find(query)
      .populate('principalId', 'name code')
      .populate('createdBy', 'name fullName email')
      .sort({ inwardDate: -1, createdAt: -1 });

    res.json({ entries });
  } catch (err) {
    next(err);
  }
});

// GET /api/stock-inward/summary
router.get('/summary', async (req, res, next) => {
  try {
    const { startDate, endDate, principalId, productId } = req.query;
    const query = { companyId: req.companyId };
    const filterProductId =
      productId && mongoose.Types.ObjectId.isValid(productId) ? String(productId) : '';

    if (principalId && mongoose.Types.ObjectId.isValid(principalId)) {
      query.principalId = principalId;
    }

    if (filterProductId) {
      query['items.productId'] = filterProductId;
    }

    if (startDate || endDate) {
      query.inwardDate = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.inwardDate.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.inwardDate.$lte = end;
      }
    }

    const [allEntries, products, principals] = await Promise.all([
      StockInward.find(query).populate('principalId', 'name code'),
      Product.find({ companyId: req.companyId }).populate('principalId', 'name code'),
      Principal.find({ companyId: req.companyId }),
    ]);

    const entries = allEntries.filter(entry => !entry.reversedAt);

    const productMetaMap = new Map(products.map((p) => [p._id.toString(), p]));
    const principalMetaMap = new Map(principals.map((pr) => [pr._id.toString(), pr.name]));

    const prodAgg = new Map();
    const prinAgg = new Map();
    const totals = {
      entryCount: entries.length,
      totalCases: 0,
      totalLooseUnits: 0,
      totalPaidPieces: 0,
      totalFreePieces: 0,
      totalUnits: 0,
      subtotal: 0,
      totalTax: 0,
      totalPurchaseValue: 0,
    };

    for (const entry of entries) {
      const entryIdStr = entry._id.toString();
      const entryPrincipalName =
        entry.principalId?.name || entry.supplierName || 'Direct / Unassigned';
      const entryPrincipalKey = entry.principalId?._id?.toString() || entryPrincipalName;

      if (!filterProductId) {
        totals.totalCases += entry.totalCases || 0;
        totals.totalLooseUnits += entry.totalLooseUnits || 0;
      }

      let entryMatchedPaid = 0;
      let entryMatchedFree = 0;
      let entryMatchedUnits = 0;
      let entryMatchedSub = 0;
      let entryMatchedTax = 0;
      let entryMatchedTotal = 0;

      for (const item of entry.items || []) {
        const pid = item.productId.toString();
        if (filterProductId && pid !== filterProductId) continue;

        const prodMeta = productMetaMap.get(pid);
        const itemPrincipalName =
          entry.principalId?.name ||
          prodMeta?.principalId?.name ||
          (prodMeta?.principalId ? principalMetaMap.get(prodMeta.principalId.toString()) : null) ||
          entry.supplierName ||
          '—';

        const freePcs = Math.max(0, Number(item.freePieces || 0));
        const totalU = Math.max(0, Number(item.totalUnits || 0));
        const paidPcs = Math.max(0, totalU - freePcs);
        const itemSub = Number(item.taxableValue || 0);
        const itemTax = Number(item.taxAmount || 0);
        const itemTotal = Number(item.lineTotal || itemSub + itemTax);

        entryMatchedPaid += paidPcs;
        entryMatchedFree += freePcs;
        entryMatchedUnits += totalU;
        entryMatchedSub = round2(entryMatchedSub + itemSub);
        entryMatchedTax = round2(entryMatchedTax + itemTax);
        entryMatchedTotal = round2(entryMatchedTotal + itemTotal);

        const existing = prodAgg.get(pid) || {
          productId: pid,
          productName: prodMeta?.name || item.productName,
          sku: prodMeta?.sku || item.sku || '',
          hsnCode: prodMeta?.hsnCode || item.hsnCode || '',
          principalName: itemPrincipalName,
          unitsPerCase: Math.max(1, Number(prodMeta?.unitsPerCase || item.unitsPerCase || 1)),
          paidPieces: 0,
          freePieces: 0,
          totalCasesReceived: 0,
          totalLooseUnits: 0,
          totalUnitsAdded: 0,
          subtotal: 0,
          taxAmount: 0,
          totalPurchaseValue: 0,
          entryIds: new Set(),
        };

        existing.paidPieces += paidPcs;
        existing.freePieces += freePcs;
        existing.totalCasesReceived += item.cases || 0;
        existing.totalLooseUnits += item.looseUnits || 0;
        existing.totalUnitsAdded += totalU;
        existing.subtotal = round2(existing.subtotal + itemSub);
        existing.taxAmount = round2(existing.taxAmount + itemTax);
        existing.totalPurchaseValue = round2(existing.totalPurchaseValue + itemTotal);
        existing.entryIds.add(entryIdStr);
        prodAgg.set(pid, existing);
      }

      totals.totalPaidPieces += entryMatchedPaid;
      totals.totalFreePieces += entryMatchedFree;
      totals.totalUnits += entryMatchedUnits;
      totals.subtotal = round2(totals.subtotal + entryMatchedSub);
      totals.totalTax = round2(totals.totalTax + entryMatchedTax);
      totals.totalPurchaseValue = round2(totals.totalPurchaseValue + entryMatchedTotal);

      const pSummary = prinAgg.get(entryPrincipalKey) || {
        principalKey: entryPrincipalKey,
        principalName: entryPrincipalName,
        entryCount: 0,
        totalCases: 0,
        totalLooseUnits: 0,
        totalUnits: 0,
        totalPurchaseValue: 0,
      };
      pSummary.entryCount += 1;
      pSummary.totalCases += entry.totalCases || 0;
      pSummary.totalLooseUnits += entry.totalLooseUnits || 0;
      pSummary.totalUnits += entryMatchedUnits;
      pSummary.totalPurchaseValue = round2(pSummary.totalPurchaseValue + entryMatchedTotal);
      prinAgg.set(entryPrincipalKey, pSummary);
    }

    const productSummary = Array.from(prodAgg.values())
      .map(({ entryIds, ...rest }) => {
        const upc = Math.max(1, Number(rest.unitsPerCase || 1));
        const totalPcs = rest.totalUnitsAdded;
        return {
          ...rest,
          entryCount: entryIds.size,
          cases: Math.floor(totalPcs / upc),
          loosePieces: totalPcs % upc,
        };
      })
      .sort((a, b) => b.totalPurchaseValue - a.totalPurchaseValue);

    res.json({
      totals,
      productSummary,
      principalSummary: Array.from(prinAgg.values()).sort(
        (a, b) => b.totalPurchaseValue - a.totalPurchaseValue
      ),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/stock-inward
router.post('/', async (req, res, next) => {
  const updatedProducts = [];
  try {
    const {
      principalId,
      supplierName,
      supplierInvoiceNumber,
      inwardDate,
      remarks,
      items: rawItems,
    } = req.body;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ message: 'At least one stock inward line item is required' });
    }

    let resolvedSupplierName = (supplierName || '').trim();
    let resolvedPrincipalId = null;
    if (principalId) {
      const principal = await Principal.findOne({ _id: principalId, companyId: req.companyId });
      if (!principal) {
        return res.status(404).json({ message: 'Selected Principal not found' });
      }
      resolvedPrincipalId = principal._id;
      if (!resolvedSupplierName) {
        resolvedSupplierName = principal.name;
      }
    }

    const productIds = rawItems.map((i) => i.productId);
    const products = await Product.find({ _id: { $in: productIds }, companyId: req.companyId });
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const calculatedItems = [];
    let totalCases = 0;
    let totalLooseUnits = 0;
    let totalFreePieces = 0;
    let totalUnits = 0;
    let subtotal = 0;
    let totalTax = 0;
    let totalAmount = 0;

    for (const raw of rawItems) {
      const product = productMap.get(String(raw.productId));
      if (!product) {
        return res.status(400).json({ message: `Product not found: ${raw.productId}` });
      }

      const upc = Math.max(1, Number(product.unitsPerCase || 1));
      const cases = Math.max(0, Number(raw.cases || 0));
      const freePieces = Math.max(0, Math.floor(Number(raw.freePieces ?? raw.freeUnits ?? 0)));

      let billedUnits = 0;
      let looseUnits = 0;
      if (raw.pcs !== undefined && raw.pcs !== '') {
        billedUnits = Math.max(0, Number(raw.pcs || 0));
        looseUnits = billedUnits % upc;
      } else {
        looseUnits = Math.max(0, Number(raw.looseUnits || 0));
        billedUnits = cases * upc + looseUnits;
      }

      const lineTotalUnits = billedUnits + freePieces;
      if (lineTotalUnits <= 0) {
        return res.status(400).json({ message: `Quantity must be greater than 0 for ${product.name}` });
      }

      const hasExplicitAmount =
        (raw.amount !== undefined && raw.amount !== '' && raw.amount !== null) ||
        (raw.taxableValue !== undefined && raw.taxableValue !== '' && raw.taxableValue !== null);
      const hasExplicitRate =
        raw.purchaseRate !== undefined && raw.purchaseRate !== '' && raw.purchaseRate !== null;

      let taxableValue = 0;
      let purchaseRate = Number(product.purchaseRate || product.rate || 0);

      if (hasExplicitAmount) {
        taxableValue = round2(Math.max(0, Number(raw.amount ?? raw.taxableValue)));
        purchaseRate = hasExplicitRate
          ? Math.max(0, Number(raw.purchaseRate))
          : billedUnits > 0
          ? round2(taxableValue / billedUnits)
          : 0;
      } else {
        purchaseRate = hasExplicitRate
          ? Math.max(0, Number(raw.purchaseRate))
          : Number(product.purchaseRate || product.rate || 0);
        taxableValue = round2(billedUnits * purchaseRate);
      }

      const gstRate =
        raw.gstRate !== undefined && raw.gstRate !== ''
          ? Math.max(0, Number(raw.gstRate))
          : Number(product.gstRate || 0);

      const taxAmount = round2((taxableValue * gstRate) / 100);
      const lineTotal = round2(taxableValue + taxAmount);

      totalCases += cases;
      totalLooseUnits += looseUnits;
      totalFreePieces += freePieces;
      totalUnits += lineTotalUnits;
      subtotal = round2(subtotal + taxableValue);
      totalTax = round2(totalTax + taxAmount);
      totalAmount = round2(totalAmount + lineTotal);

      calculatedItems.push({
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        hsnCode: product.hsnCode,
        unitsPerCase: upc,
        batchNotes: raw.batchNotes || '',
        cases,
        looseUnits,
        billedUnits,
        freePieces,
        totalUnits: lineTotalUnits,
        purchaseRate,
        gstRate,
        taxableValue,
        taxAmount,
        lineTotal,
      });
    }

    const count = await StockInward.countDocuments({ companyId: req.companyId });
    const inwardNumber = `GRN-${String(1001 + count).padStart(4, '0')}`;
    const entryDate = inwardDate ? new Date(inwardDate) : new Date();

    // Atomically increment Product.stockQty for each item
    const ledgerPayloads = [];
    for (const item of calculatedItems) {
      const updateOps = {
        $inc: { stockQty: item.totalUnits },
        $set: { stockTracked: true },
      };
      if (item.purchaseRate > 0) {
        updateOps.$set.purchaseRate = item.purchaseRate;
      }

      const updated = await Product.findOneAndUpdate(
        { _id: item.productId, companyId: req.companyId },
        updateOps,
        { new: true }
      );
      if (!updated) {
        throw new Error(`Failed to update stock for ${item.productName}`);
      }
      updatedProducts.push({ productId: item.productId, qty: item.totalUnits });

      ledgerPayloads.push({
        companyId: req.companyId,
        productId: item.productId,
        type: 'INWARD',
        quantity: item.totalUnits,
        quantityChange: item.totalUnits,
        cases: item.cases,
        looseUnits: item.looseUnits,
        balanceAfter: updated.stockQty,
        unitCost: item.purchaseRate,
        referenceType: 'PURCHASE',
        referenceNumber: (supplierInvoiceNumber || '').trim() || inwardNumber,
        supplierName: resolvedSupplierName,
        remarks: item.batchNotes || remarks || `Inward ${inwardNumber}`,
        date: entryDate,
      });
    }

    const inwardEntry = await StockInward.create({
      companyId: req.companyId,
      inwardNumber,
      supplierInvoiceNumber: (supplierInvoiceNumber || '').trim(),
      principalId: resolvedPrincipalId,
      supplierName: resolvedSupplierName,
      inwardDate: entryDate,
      items: calculatedItems,
      totalItems: calculatedItems.length,
      totalCases,
      totalLooseUnits,
      totalFreePieces,
      totalUnits,
      subtotal,
      totalTax,
      totalAmount,
      remarks: remarks || '',
      createdBy: req.user?._id || null,
      enteredByName: req.user?.name || req.user?.fullName || '',
    });

    await StockLedger.insertMany(
      ledgerPayloads.map((l) => ({ ...l, referenceId: inwardEntry._id }))
    );

    const populated = await StockInward.findById(inwardEntry._id)
      .populate('principalId', 'name code')
      .populate('createdBy', 'name fullName email');
    res.status(201).json({ entry: populated });
  } catch (err) {
    // Compensating rollback if anything fails midway
    for (const u of updatedProducts) {
      await Product.updateOne({ _id: u.productId, companyId: req.companyId }, { $inc: { stockQty: -u.qty } });
    }
    next(err);
  }
});

// DELETE remains a compatibility alias, but now records a reversal rather than deleting history.
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid stock inward ID' });
    const entry = await StockInward.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!entry) return res.status(404).json({ message: 'Stock inward entry not found' });
    if (entry.reversedAt) return res.json({ message: 'Stock inward was already reversed.', entry, alreadyReversed: true });

    const totals = new Map();
    for (const item of entry.items || []) {
      const key = String(item.productId || '');
      const units = Number(item.totalUnits);
      if (!key || !Number.isFinite(units) || units <= 0) return res.status(409).json({ message: 'Invalid historical inward item; reconcile before reversal.' });
      totals.set(key, (totals.get(key) || 0) + units);
    }
    if (!totals.size) return res.status(409).json({ message: 'Inward has no items; reconcile before reversal.' });
    for (const [productId, units] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
      const product = await Product.findOneAndUpdate(
        { _id: productId, companyId: req.companyId, stockQty: { $gte: units } },
        { $inc: { stockQty: -units } }, { new: true }
      );
      if (!product) return res.status(409).json({ message: 'A product is missing or has insufficient stock. Reconcile inventory before reversal.' });
      const perCase = Math.max(1, Number(product.unitsPerCase || 1));
      await StockLedger.create({
        companyId: req.companyId, productId, type: 'ADJUSTMENT', quantity: units,
        quantityChange: -units, cases: Math.floor(units / perCase), looseUnits: units % perCase,
        balanceAfter: product.stockQty, referenceType: 'PURCHASE', referenceId: entry._id,
        referenceNumber: entry.inwardNumber, remarks: 'Reversal of stock inward',
      });
    }
    entry.reversedAt = new Date();
    entry.reversedBy = req.user._id;
    await entry.save();
    return res.json({ message: 'Stock inward reversed; history retained.', entry, alreadyReversed: false });
  } catch (err) { next(err); }
});

export default router;
