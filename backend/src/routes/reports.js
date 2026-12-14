import express from 'express';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import Beat from '../models/Beat.js';
import Principal from '../models/Principal.js';
import { authenticate, requireCompanyScope, protectWrites, paymentRoles } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);
router.use(protectWrites(paymentRoles));

// GET /api/reports/daily
router.get('/daily', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { date, beatId, vehicleId } = req.query;

    const targetDate = date ? new Date(date) : new Date();
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const invoiceQuery = {
      companyId,
      invoiceDate: { $gte: startOfDay, $lte: endOfDay },
    };
    if (beatId) invoiceQuery.beatId = beatId;
    if (vehicleId) invoiceQuery.vehicleId = vehicleId;

    const paymentQuery = {
      companyId,
      paymentDate: { $gte: startOfDay, $lte: endOfDay },
    };

    const [bills, collections] = await Promise.all([
      Invoice.find(invoiceQuery)
        .populate('shopId', 'name gstin')
        .populate('salesmanId', 'name code')
        .populate('vehicleId', 'vehicleNumber driverName')
        .populate('beatId', 'name code')
        .sort({ invoiceDate: -1 }),
      Payment.find(paymentQuery)
        .populate('shopId', 'name')
        .populate('invoiceId', 'invoiceNumber')
        .sort({ paymentDate: -1 }),
    ]);

    // Collection summary by mode
    const collectionByMode = { Cash: 0, UPI: 0, Bank: 0, Cheque: 0 };
    let totalCollected = 0;
    for (const p of collections) {
      collectionByMode[p.mode] = round2((collectionByMode[p.mode] || 0) + p.amount);
      totalCollected = round2(totalCollected + p.amount);
    }

    // Van Loading List aggregated by product (converted into normalized Cases & Loose Units)
    const vanLoadingMap = new Map();
    for (const inv of bills) {
      for (const item of inv.items) {
        const key = item.productId.toString();
        const existing = vanLoadingMap.get(key) || {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          hsnCode: item.hsnCode,
          unitsPerCase: item.unitsPerCase || 1,
          totalUnits: 0,
          totalValue: 0,
          invoiceCount: 0,
        };
        existing.totalUnits += item.totalUnits;
        existing.totalValue = round2(existing.totalValue + item.totalAmount);
        existing.invoiceCount += 1;
        vanLoadingMap.set(key, existing);
      }
    }

    const vanLoadingList = Array.from(vanLoadingMap.values()).map((entry) => {
      const upc = entry.unitsPerCase || 1;
      return {
        ...entry,
        cases: Math.floor(entry.totalUnits / upc),
        looseUnits: entry.totalUnits % upc,
      };
    });

    const totalSalesValue = round2(bills.reduce((sum, b) => sum + b.grandTotal, 0));

    res.json({
      date: startOfDay.toISOString().slice(0, 10),
      bills,
      collections,
      collectionSummary: {
        totalCollected,
        byMode: collectionByMode,
      },
      vanLoadingList,
      summary: {
        billCount: bills.length,
        totalSalesValue,
        totalCollected,
        totalCasesToLoad: vanLoadingList.reduce((sum, v) => sum + v.cases, 0),
        totalLooseToLoad: vanLoadingList.reduce((sum, v) => sum + v.looseUnits, 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/gst-summary
router.get('/gst-summary', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { startDate, endDate } = req.query;

    const query = { companyId };
    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) query.invoiceDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }

    const invoices = await Invoice.find(query).sort({ invoiceDate: -1 });

    const b2bInvoices = [];
    const b2cInvoices = [];
    const hsnAggMap = new Map();

    const gstr3b = {
      taxableValue: 0,
      igst: 0,
      cgst: 0,
      sgst: 0,
      totalTax: 0,
      invoiceValue: 0,
      intraStateTaxable: 0,
      interStateTaxable: 0,
    };

    for (const inv of invoices) {
      const hasGstin = Boolean(inv.shopGstin && inv.shopGstin.trim().length >= 15);
      const row = {
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        shopName: inv.shopName,
        shopGstin: inv.shopGstin || 'URP',
        placeOfSupply: inv.shopStateCode,
        supplyType: inv.supplyType,
        taxableValue: inv.subtotal,
        cgst: inv.cgstTotal,
        sgst: inv.sgstTotal,
        igst: inv.igstTotal,
        totalTax: inv.totalTax,
        invoiceValue: inv.grandTotal,
      };

      if (hasGstin) {
        b2bInvoices.push(row);
      } else {
        b2cInvoices.push(row);
      }

      gstr3b.taxableValue = round2(gstr3b.taxableValue + inv.subtotal);
      gstr3b.igst = round2(gstr3b.igst + inv.igstTotal);
      gstr3b.cgst = round2(gstr3b.cgst + inv.cgstTotal);
      gstr3b.sgst = round2(gstr3b.sgst + inv.sgstTotal);
      gstr3b.totalTax = round2(gstr3b.totalTax + inv.totalTax);
      gstr3b.invoiceValue = round2(gstr3b.invoiceValue + inv.grandTotal);

      if (inv.supplyType === 'INTRA_STATE') {
        gstr3b.intraStateTaxable = round2(gstr3b.intraStateTaxable + inv.subtotal);
      } else {
        gstr3b.interStateTaxable = round2(gstr3b.interStateTaxable + inv.subtotal);
      }

      for (const h of inv.hsnSummary || []) {
        const key = `${h.hsnCode}_${h.gstRate}`;
        const existing = hsnAggMap.get(key) || {
          hsnCode: h.hsnCode,
          gstRate: h.gstRate,
          totalQty: 0,
          taxableValue: 0,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalTax: 0,
        };
        existing.taxableValue = round2(existing.taxableValue + h.taxableValue);
        existing.cgstAmount = round2(existing.cgstAmount + h.cgstAmount);
        existing.sgstAmount = round2(existing.sgstAmount + h.sgstAmount);
        existing.igstAmount = round2(existing.igstAmount + h.igstAmount);
        existing.totalTax = round2(existing.totalTax + h.totalTax);
        hsnAggMap.set(key, existing);
      }

      for (const item of inv.items || []) {
        const key = `${item.hsnCode}_${item.gstRate}`;
        if (hsnAggMap.has(key)) {
          hsnAggMap.get(key).totalQty += item.totalUnits;
        }
      }
    }

    // Group B2C by GST rate & place of supply
    const b2cSummaryMap = new Map();
    for (const inv of invoices) {
      if (inv.shopGstin && inv.shopGstin.trim().length >= 15) continue;
      for (const item of inv.items || []) {
        const key = `${inv.shopStateCode}_${item.gstRate}`;
        const existing = b2cSummaryMap.get(key) || {
          placeOfSupply: inv.shopStateCode,
          supplyType: inv.supplyType,
          gstRate: item.gstRate,
          taxableValue: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalValue: 0,
        };
        existing.taxableValue = round2(existing.taxableValue + item.taxableValue);
        existing.cgst = round2(existing.cgst + item.cgstAmount);
        existing.sgst = round2(existing.sgst + item.sgstAmount);
        existing.igst = round2(existing.igst + item.igstAmount);
        existing.totalValue = round2(existing.totalValue + item.totalAmount);
        b2cSummaryMap.set(key, existing);
      }
    }

    res.json({
      company: req.company,
      gstr1: {
        b2b: b2bInvoices,
        b2c: Array.from(b2cSummaryMap.values()),
        b2cInvoices,
        hsn: Array.from(hsnAggMap.values()).sort((a, b) => a.hsnCode.localeCompare(b.hsnCode)),
      },
      gstr3b,
      invoiceCount: invoices.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/gst
router.get('/gst', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { startDate, endDate } = req.query;

    const query = {
      companyId,
      status: { $nin: ['CANCELLED', 'DRAFT'] },
    };

    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) {
        const s = new Date(`${startDate}T00:00:00`);
        if (!Number.isNaN(s.getTime())) query.invoiceDate.$gte = s;
      }
      if (endDate) {
        const e = new Date(`${endDate}T23:59:59.999`);
        if (!Number.isNaN(e.getTime())) query.invoiceDate.$lte = e;
      }
    }

    const invoices = await Invoice.find(query).sort({ invoiceDate: -1 });

    const summary = {
      taxableValue: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalTax: 0,
    };

    const rateMap = new Map();
    const hsnMap = new Map();

    for (const inv of invoices) {
      const invTaxable = Number(inv.subtotal || 0);
      const isIntra = inv.supplyType !== 'INTER_STATE';
      let invCgst = Number(inv.cgstTotal || 0);
      let invSgst = Number(inv.sgstTotal || 0);
      let invIgst = Number(inv.igstTotal || 0);
      const invTotalTax = Number(inv.totalTax || 0);

      if (invTotalTax > 0 && invCgst === 0 && invSgst === 0 && invIgst === 0) {
        if (isIntra) {
          invCgst = round2(invTotalTax / 2);
          invSgst = round2(invTotalTax - invCgst);
        } else {
          invIgst = round2(invTotalTax);
        }
      }

      summary.taxableValue = round2(summary.taxableValue + invTaxable);
      summary.cgst = round2(summary.cgst + invCgst);
      summary.sgst = round2(summary.sgst + invSgst);
      summary.igst = round2(summary.igst + invIgst);
      summary.totalTax = round2(summary.totalTax + (invTotalTax || invCgst + invSgst + invIgst));

      for (const item of inv.items || []) {
        const rate = Number(item.gstRate || 0);
        const itemTaxable = Number(item.taxableValue || 0);
        let itemCgst = Number(item.cgstAmount || 0);
        let itemSgst = Number(item.sgstAmount || 0);
        let itemIgst = Number(item.igstAmount || 0);
        let itemTax = round2(itemCgst + itemSgst + itemIgst);

        if (itemTax === 0 && rate > 0 && itemTaxable > 0) {
          itemTax = round2((itemTaxable * rate) / 100);
          if (isIntra) {
            itemCgst = round2(itemTax / 2);
            itemSgst = round2(itemTax - itemCgst);
          } else {
            itemIgst = itemTax;
          }
        }

        const rateEntry = rateMap.get(rate) || {
          gstRate: rate,
          taxableValue: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalTax: 0,
        };
        rateEntry.taxableValue = round2(rateEntry.taxableValue + itemTaxable);
        rateEntry.cgst = round2(rateEntry.cgst + itemCgst);
        rateEntry.sgst = round2(rateEntry.sgst + itemSgst);
        rateEntry.igst = round2(rateEntry.igst + itemIgst);
        rateEntry.totalTax = round2(rateEntry.totalTax + itemTax);
        rateMap.set(rate, rateEntry);

        const hsnCode = String(item.hsnCode || '').trim();
        const hsnKey = `${hsnCode}__${rate}`;
        const hsnEntry = hsnMap.get(hsnKey) || {
          hsnCode,
          gstRate: rate,
          quantity: 0,
          taxableValue: 0,
          tax: 0,
        };
        hsnEntry.quantity += Number(item.totalUnits || 0);
        hsnEntry.taxableValue = round2(hsnEntry.taxableValue + itemTaxable);
        hsnEntry.tax = round2(hsnEntry.tax + itemTax);
        hsnMap.set(hsnKey, hsnEntry);
      }
    }

    const byRate = Array.from(rateMap.values()).sort((a, b) => a.gstRate - b.gstRate);
    const hsnSummary = Array.from(hsnMap.values()).sort((a, b) => {
      const codeCmp = (a.hsnCode || 'zzz').localeCompare(b.hsnCode || 'zzz');
      return codeCmp !== 0 ? codeCmp : a.gstRate - b.gstRate;
    });

    res.json({
      issuedInvoicesCount: invoices.length,
      summary,
      byRate,
      hsnSummary,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/overview
router.get('/overview', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { startDate, endDate, groupBy = 'monthly' } = req.query;
    const mode = String(groupBy || 'monthly').toLowerCase();

    const dateFilter = {};
    let startObj = null;
    let endObj = null;
    if (startDate) {
      startObj = new Date(`${startDate}T00:00:00`);
      if (!Number.isNaN(startObj.getTime())) {
        dateFilter.$gte = startObj;
      }
    }
    if (endDate) {
      endObj = new Date(`${endDate}T23:59:59.999`);
      if (!Number.isNaN(endObj.getTime())) {
        dateFilter.$lte = endObj;
      }
    }

    const periodQuery = { companyId };
    if (dateFilter.$gte || dateFilter.$lte) {
      periodQuery.invoiceDate = dateFilter;
    }

    // Optional previous period query for delta comparison
    let prevPeriodQuery = null;
    if (startObj && endObj && endObj >= startObj) {
      const spanMs = endObj.getTime() - startObj.getTime() + 1;
      const prevEnd = new Date(startObj.getTime() - 1);
      const prevStart = new Date(prevEnd.getTime() - spanMs + 1);
      prevPeriodQuery = {
        companyId,
        invoiceDate: { $gte: prevStart, $lte: prevEnd },
      };
    }

    const [
      periodInvoices,
      prevInvoices,
      totalCompanyShops,
      totalProducts,
      shops,
      products,
      principals,
    ] = await Promise.all([
      Invoice.find(periodQuery).sort({ invoiceDate: 1, createdAt: 1 }),
      prevPeriodQuery
        ? Invoice.find(prevPeriodQuery).select('grandTotal status shopId')
        : Promise.resolve([]),
      Shop.countDocuments({ companyId, isActive: { $ne: false } }),
      Product.countDocuments({ companyId, isActive: { $ne: false } }),
      Shop.find({ companyId }).select('name'),
      Product.find({ companyId }).select('name principalId'),
      Principal.find({ companyId }).select('name code'),
    ]);

    const shopNameMap = new Map(shops.map((s) => [s._id.toString(), s.name]));
    const productMetaMap = new Map(products.map((p) => [p._id.toString(), p]));
    const principalMetaMap = new Map(principals.map((pr) => [pr._id.toString(), pr]));

    const nonCancelled = periodInvoices.filter((inv) => inv.status !== 'CANCELLED');
    const prevNonCancelled = prevInvoices.filter((inv) => inv.status !== 'CANCELLED');

    const totalInvoices = nonCancelled.length;
    const salesValue = round2(nonCancelled.reduce((sum, inv) => sum + Number(inv.grandTotal || 0), 0));
    const billedShopIds = new Set(
      nonCancelled.map((inv) => inv.shopId?.toString()).filter(Boolean)
    );
    const activeShops = billedShopIds.size;

    const prevSalesValue = round2(
      prevNonCancelled.reduce((sum, inv) => sum + Number(inv.grandTotal || 0), 0)
    );
    const prevInvoicesCount = prevNonCancelled.length;

    const formatPctSubtext = (curr, prev, fallback) => {
      if (!prevPeriodQuery || prev === 0) return fallback;
      const pct = round2(((curr - prev) / prev) * 100);
      const sign = pct > 0 ? '+' : '';
      return `${sign}${pct}% vs previous period`;
    };

    // Status distribution across ALL period invoices
    const statusCounts = {
      Paid: 0,
      Pending: 0,
      Overdue: 0,
      Cancelled: 0,
      Draft: 0,
    };
    const now = new Date();
    for (const inv of periodInvoices) {
      if (inv.status === 'PAID') statusCounts.Paid += 1;
      else if (inv.status === 'CANCELLED') statusCounts.Cancelled += 1;
      else if (inv.status === 'DRAFT') statusCounts.Draft += 1;
      else if (inv.status === 'OVERDUE') statusCounts.Overdue += 1;
      else if (inv.dueDate && new Date(inv.dueDate) < now && Number(inv.balanceDue || 0) > 0) {
        statusCounts.Overdue += 1;
      } else {
        statusCounts.Pending += 1;
      }
    }

    const allPeriodTotal = periodInvoices.length;
    const STATUS_COLORS = {
      Paid: '#16a34a',
      Pending: '#f59e0b',
      Overdue: '#dc2626',
      Cancelled: '#94a3b8',
      Draft: '#cbd5e1',
    };
    const statusDistribution = Object.keys(statusCounts).map((label) => {
      const count = statusCounts[label];
      const percentage =
        allPeriodTotal > 0 ? Number(((count / allPeriodTotal) * 100).toFixed(1)) : 0;
      return {
        status: label,
        count,
        percentage,
        color: STATUS_COLORS[label],
      };
    });

    // Build chart buckets (Monthly, Weekly, Daily)
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const bucketsMap = new Map();

    const formatDayLabel = (d) => `${String(d.getDate()).padStart(2, '0')} ${monthNames[d.getMonth()]}`;

    const getBucketKeyAndLabel = (dateVal) => {
      const d = new Date(dateVal);
      if (mode === 'daily') {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        return { key, label: formatDayLabel(d) };
      }
      if (mode === 'weekly') {
        const day = d.getDay();
        const diff = day === 0 ? 6 : day - 1;
        const wkStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
        const key = `${wkStart.getFullYear()}-${String(wkStart.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(wkStart.getDate()).padStart(2, '0')}`;
        return { key, label: formatDayLabel(wkStart) };
      }
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
      return { key, label };
    };

    if (startObj && endObj && endObj >= startObj) {
      if (mode === 'monthly') {
        const cursor = new Date(startObj.getFullYear(), startObj.getMonth(), 1);
        const limit = new Date(endObj.getFullYear(), endObj.getMonth(), 1);
        while (cursor <= limit && bucketsMap.size < 36) {
          const { key, label } = getBucketKeyAndLabel(cursor);
          bucketsMap.set(key, { key, label, value: 0, count: 0 });
          cursor.setMonth(cursor.getMonth() + 1);
        }
      } else if (mode === 'weekly') {
        const day = startObj.getDay();
        const diff = day === 0 ? 6 : day - 1;
        const cursor = new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate() - diff);
        while (cursor <= endObj && bucketsMap.size < 60) {
          const { key, label } = getBucketKeyAndLabel(cursor);
          bucketsMap.set(key, { key, label, value: 0, count: 0 });
          cursor.setDate(cursor.getDate() + 7);
        }
      } else {
        const dayDiff = Math.ceil((endObj - startObj) / (1000 * 60 * 60 * 24));
        if (dayDiff <= 90) {
          const cursor = new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate());
          while (cursor <= endObj) {
            const { key, label } = getBucketKeyAndLabel(cursor);
            bucketsMap.set(key, { key, label, value: 0, count: 0 });
            cursor.setDate(cursor.getDate() + 1);
          }
        }
      }
    }

    const shopAgg = new Map();
    const productAgg = new Map();
    const principalAgg = new Map();

    for (const inv of nonCancelled) {
      const { key, label } = getBucketKeyAndLabel(inv.invoiceDate || inv.createdAt);
      const b = bucketsMap.get(key) || { key, label, value: 0, count: 0 };
      b.value = round2(b.value + Number(inv.grandTotal || 0));
      b.count += 1;
      bucketsMap.set(key, b);

      // Top Shops
      const sId = inv.shopId?.toString();
      if (sId) {
        const existingShop = shopAgg.get(sId) || {
          shopId: sId,
          shopName: inv.shopName || shopNameMap.get(sId) || 'Shop',
          invoiceCount: 0,
          amount: 0,
        };
        existingShop.invoiceCount += 1;
        existingShop.amount = round2(existingShop.amount + Number(inv.grandTotal || 0));
        shopAgg.set(sId, existingShop);
      }

      // Top Products & Principals
      if (Array.isArray(inv.items) && inv.items.length > 0) {
        for (const item of inv.items) {
          const pid = item.productId?.toString();
          const pMeta = pid ? productMetaMap.get(pid) : null;
          if (pid) {
            const existingProd = productAgg.get(pid) || {
              productId: pid,
              productName: item.productName || pMeta?.name || 'Product',
              qty: 0,
              value: 0,
            };
            existingProd.qty += Number(item.totalUnits || 0);
            existingProd.value = round2(existingProd.value + Number(item.totalAmount || 0));
            productAgg.set(pid, existingProd);
          }

          const prId =
            (inv.principalId ? inv.principalId.toString() : null) ||
            (pMeta?.principalId ? pMeta.principalId.toString() : null) ||
            'direct';
          const prMeta = prId !== 'direct' ? principalMetaMap.get(prId) : null;
          const prName = prMeta?.name || req.company?.name || 'Direct';
          const prCode = prMeta?.code || '';
          const existingPr = principalAgg.get(prId) || {
            principalId: prId,
            name: prName,
            code: prCode,
            sales: 0,
          };
          existingPr.sales = round2(existingPr.sales + Number(item.totalAmount || 0));
          principalAgg.set(prId, existingPr);
        }
      } else {
        const prId = inv.principalId ? inv.principalId.toString() : 'direct';
        const prMeta = prId !== 'direct' ? principalMetaMap.get(prId) : null;
        const existingPr = principalAgg.get(prId) || {
          principalId: prId,
          name: prMeta?.name || req.company?.name || 'Direct',
          code: prMeta?.code || '',
          sales: 0,
        };
        existingPr.sales = round2(existingPr.sales + Number(inv.grandTotal || 0));
        principalAgg.set(prId, existingPr);
      }
    }

    const totalPrincipalSales = Array.from(principalAgg.values()).reduce(
      (sum, p) => sum + p.sales,
      0
    );
    const principalsBreakdown = Array.from(principalAgg.values())
      .map((p) => ({
        ...p,
        share: totalPrincipalSales > 0 ? Number(((p.sales / totalPrincipalSales) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.sales - a.sales);

    res.json({
      kpis: {
        totalInvoices,
        totalInvoicesSubtext: formatPctSubtext(
          totalInvoices,
          prevInvoicesCount,
          `${allPeriodTotal} total in period`
        ),
        salesValue,
        salesValueSubtext: formatPctSubtext(
          salesValue,
          prevSalesValue,
          `Avg ₹ ${totalInvoices > 0 ? round2(salesValue / totalInvoices).toLocaleString('en-IN') : '0'} / bill`
        ),
        activeShops,
        activeShopsSubtext: `of ${totalCompanyShops} total shops`,
        totalProducts,
        totalProductsSubtext: `${productAgg.size} sold in period`,
      },
      salesChart: Array.from(bucketsMap.values()).sort((a, b) => a.key.localeCompare(b.key)),
      statusDistribution,
      allPeriodInvoicesCount: allPeriodTotal,
      topShops: Array.from(shopAgg.values())
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10),
      topProducts: Array.from(productAgg.values())
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      principalsBreakdown,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/analytics-overview
router.get('/analytics-overview', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const now = new Date();

    const [invoices, payments, beats, products, principals] = await Promise.all([
      Invoice.find({ companyId }).sort({ invoiceDate: -1 }),
      Payment.find({ companyId }),
      Beat.find({ companyId }),
      Product.find({ companyId }),
      Principal.find({ companyId }),
    ]);

    const beatMap = new Map(beats.map((b) => [b._id.toString(), b.name]));
    const principalMap = new Map(principals.map((pr) => [pr._id.toString(), pr.name]));
    const productPrincipalMap = new Map(
      products.map((p) => [p._id.toString(), p.principalId ? p.principalId.toString() : null])
    );

    let totalSales = 0;
    let totalTax = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    let intraSales = 0;
    let interSales = 0;

    // Monthly trend (last 6 months)
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyMap = new Map();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap.set(key, {
        key,
        label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        sales: 0,
        collected: 0,
        invoiceCount: 0,
      });
    }

    const beatPerfMap = new Map();
    const brandPerfMap = new Map();
    const shopPerfMap = new Map();

    for (const inv of invoices) {
      totalSales = round2(totalSales + (inv.grandTotal || 0));
      totalTax = round2(totalTax + (inv.totalTax || 0));
      totalOutstanding = round2(totalOutstanding + (inv.balanceDue || 0));

      if (inv.supplyType === 'INTRA_STATE') {
        intraSales = round2(intraSales + (inv.grandTotal || 0));
      } else {
        interSales = round2(interSales + (inv.grandTotal || 0));
      }

      const d = new Date(inv.invoiceDate);
      const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (monthlyMap.has(mKey)) {
        const m = monthlyMap.get(mKey);
        m.sales = round2(m.sales + (inv.grandTotal || 0));
        m.invoiceCount += 1;
      }

      // Beat-wise aggregation
      const bId = inv.beatId ? inv.beatId.toString() : 'unassigned';
      const beatName = inv.beatId ? beatMap.get(bId) || 'Other Beat' : 'Direct / Counter';
      const beatEntry = beatPerfMap.get(bId) || {
        beatId: bId,
        beatName,
        invoiceCount: 0,
        salesValue: 0,
        collected: 0,
        outstanding: 0,
      };
      beatEntry.invoiceCount += 1;
      beatEntry.salesValue = round2(beatEntry.salesValue + (inv.grandTotal || 0));
      beatEntry.collected = round2(beatEntry.collected + (inv.amountPaid || 0));
      beatEntry.outstanding = round2(beatEntry.outstanding + (inv.balanceDue || 0));
      beatPerfMap.set(bId, beatEntry);

      // Shop-wise top revenue
      const sId = inv.shopId.toString();
      const shopEntry = shopPerfMap.get(sId) || {
        shopId: sId,
        shopName: inv.shopName,
        invoiceCount: 0,
        salesValue: 0,
      };
      shopEntry.invoiceCount += 1;
      shopEntry.salesValue = round2(shopEntry.salesValue + (inv.grandTotal || 0));
      shopPerfMap.set(sId, shopEntry);

      // Brand / Principal-wise aggregation
      for (const item of inv.items || []) {
        const prId = productPrincipalMap.get(item.productId.toString()) || 'other';
        const brandName = prId !== 'other' ? principalMap.get(prId) || 'Own Brand' : 'Own / Unassigned';
        const brandEntry = brandPerfMap.get(prId) || {
          principalId: prId,
          brandName,
          unitsSold: 0,
          taxableValue: 0,
          totalValue: 0,
        };
        brandEntry.unitsSold += item.totalUnits || 0;
        brandEntry.taxableValue = round2(brandEntry.taxableValue + (item.taxableValue || 0));
        brandEntry.totalValue = round2(brandEntry.totalValue + (item.totalAmount || 0));
        brandPerfMap.set(prId, brandEntry);
      }
    }

    for (const pay of payments) {
      totalCollected = round2(totalCollected + (pay.amount || 0));
      const d = new Date(pay.paymentDate);
      const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (monthlyMap.has(mKey)) {
        const m = monthlyMap.get(mKey);
        m.collected = round2(m.collected + (pay.amount || 0));
      }
    }

    res.json({
      summary: {
        totalSales,
        totalTax,
        totalCollected,
        totalOutstanding,
        invoiceCount: invoices.length,
        avgInvoiceValue: invoices.length > 0 ? round2(totalSales / invoices.length) : 0,
        intraSales,
        interSales,
      },
      monthlyTrend: Array.from(monthlyMap.values()),
      beatPerformance: Array.from(beatPerfMap.values()).sort((a, b) => b.salesValue - a.salesValue),
      brandPerformance: Array.from(brandPerfMap.values()).sort((a, b) => b.totalValue - a.totalValue),
      topShops: Array.from(shopPerfMap.values())
        .sort((a, b) => b.salesValue - a.salesValue)
        .slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/daily-sales-bills (and /api/reports/daily-sales alias)
const handleDailySalesBills = async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { date, startDate, endDate, principalId, beatId, salesmanId, vehicleId, search } = req.query;

    const rangeStart = startDate || date;
    const rangeEnd = endDate || date;
    const startOfDay = rangeStart ? new Date(rangeStart) : new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = rangeEnd ? new Date(rangeEnd) : new Date(startOfDay);
    endOfDay.setHours(23, 59, 59, 999);

    const query = {
      companyId,
      status: { $nin: ['CANCELLED', 'DRAFT'] },
      invoiceDate: { $gte: startOfDay, $lte: endOfDay },
    };
    if (beatId) query.beatId = beatId;
    if (salesmanId) query.salesmanId = salesmanId;
    if (vehicleId) query.vehicleId = vehicleId;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ invoiceNumber: regex }, { shopName: regex }, { shopGstin: regex }];
    }

    const [rawBills, products, principals] = await Promise.all([
      Invoice.find(query)
        .populate('beatId', 'name areaCode')
        .populate('salesmanId', 'name employeeCode')
        .populate('vehicleId', 'vehicleNumber vehicleType')
        .populate('shopId', 'name gstin')
        .populate('principalId', 'name code')
        .sort({ invoiceDate: -1, createdAt: -1 }),
      Product.find({ companyId }).select('principalId'),
      Principal.find({ companyId }).select('name'),
    ]);

    const principalNameMap = new Map(principals.map((p) => [p._id.toString(), p.name]));
    const prodPrincipalMap = new Map(
      products.map((p) => [p._id.toString(), p.principalId ? p.principalId.toString() : null])
    );

    let bills = rawBills.map((inv) => {
      const obj = inv.toObject();
      let resolvedPrincipalId = obj.principalId?._id?.toString() || null;
      let principalName = obj.principalId?.name || '';
      if (!principalName && obj.items?.length) {
        const firstPid = obj.items[0].productId?.toString();
        const inferredPrId = firstPid ? prodPrincipalMap.get(firstPid) : null;
        if (inferredPrId) {
          resolvedPrincipalId = inferredPrId;
          principalName = principalNameMap.get(inferredPrId) || '';
        }
      }
      return {
        ...obj,
        resolvedPrincipalId,
        principalName: principalName || '—',
      };
    });

    if (principalId) {
      bills = bills.filter((b) => b.resolvedPrincipalId === principalId);
    }

    const billIds = bills.map((b) => b._id);
    const payments = billIds.length
      ? await Payment.find({ companyId, invoiceId: { $in: billIds } }).select('invoiceId amount mode')
      : [];

    const paymentMap = new Map();
    for (const p of payments) {
      const key = p.invoiceId.toString();
      const entry = paymentMap.get(key) || { cash: 0, cheque: 0, online: 0 };
      if (p.mode === 'Cash') entry.cash = round2(entry.cash + p.amount);
      else if (p.mode === 'Cheque') entry.cheque = round2(entry.cheque + p.amount);
      else entry.online = round2(entry.online + p.amount);
      paymentMap.set(key, entry);
    }

    bills = bills.map((b) => {
      const pay = paymentMap.get(b._id.toString()) || { cash: 0, cheque: 0, online: 0 };
      return {
        ...b,
        cashPaid: pay.cash,
        chequePaid: pay.cheque,
        onlinePaid: pay.online,
      };
    });

    const summary = bills.reduce(
      (acc, inv) => {
        const discount = Number(inv.totalDiscount || 0);
        const taxable = Number(inv.subtotal || 0);
        const gross = Number(inv.grossAmount || round2(taxable + discount));
        acc.billCount += 1;
        acc.grossTotal = round2(acc.grossTotal + gross);
        acc.discountTotal = round2(acc.discountTotal + discount);
        acc.taxableTotal = round2(acc.taxableTotal + taxable);
        acc.gstTotal = round2(acc.gstTotal + Number(inv.totalTax || 0));
        acc.roundOffTotal = round2(acc.roundOffTotal + Number(inv.roundOff || 0));
        acc.grandTotal = round2(acc.grandTotal + Number(inv.grandTotal || 0));
        acc.paidTotal = round2(acc.paidTotal + Number(inv.amountPaid || 0));
        acc.cashTotal = round2(acc.cashTotal + Number(inv.cashPaid || 0));
        acc.chequeTotal = round2(acc.chequeTotal + Number(inv.chequePaid || 0));
        acc.onlineTotal = round2(acc.onlineTotal + Number(inv.onlinePaid || 0));
        acc.balanceDueTotal = round2(acc.balanceDueTotal + Number(inv.balanceDue || 0));
        return acc;
      },
      {
        billCount: 0,
        grossTotal: 0,
        schemeTotal: 0,
        discountTotal: 0,
        taxableTotal: 0,
        gstTotal: 0,
        roundOffTotal: 0,
        grandTotal: 0,
        paidTotal: 0,
        cashTotal: 0,
        chequeTotal: 0,
        onlineTotal: 0,
        creditTotal: 0,
        balanceDueTotal: 0,
      }
    );

    res.json({
      date: startOfDay.toISOString().slice(0, 10),
      startDate: startOfDay.toISOString().slice(0, 10),
      endDate: endOfDay.toISOString().slice(0, 10),
      bills,
      summary,
    });
  } catch (err) {
    next(err);
  }
};

router.get('/daily-sales-bills', handleDailySalesBills);
router.get('/daily-sales', handleDailySalesBills);

// GET /api/reports/sale-summary
router.get('/sale-summary', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { startDate, endDate, principalId, beatId, salesmanId, vehicleId } = req.query;

    const query = {
      companyId,
      status: { $nin: ['CANCELLED', 'DRAFT'] },
    };
    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.invoiceDate.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }
    if (beatId) query.beatId = beatId;
    if (salesmanId) query.salesmanId = salesmanId;
    if (vehicleId) query.vehicleId = vehicleId;

    const [rawInvoices, products, principals] = await Promise.all([
      Invoice.find(query).sort({ invoiceDate: -1 }),
      Product.find({ companyId }),
      Principal.find({ companyId }),
    ]);

    const principalMap = new Map(principals.map((pr) => [pr._id.toString(), pr.name]));
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const invoices = principalId
      ? rawInvoices.filter((inv) => {
          const directPr = inv.principalId ? inv.principalId.toString() : null;
          if (directPr) return directPr === principalId;
          const firstPid = inv.items?.[0]?.productId?.toString();
          const inferredPr = firstPid ? productMap.get(firstPid)?.principalId?.toString() : null;
          return inferredPr === principalId;
        })
      : rawInvoices;

    const productAgg = new Map();
    const brandAgg = new Map();
    const totals = {
      billCount: invoices.length,
      grossSales: 0,
      schemeAmount: 0,
      totalDiscount: 0,
      taxableValue: 0,
      cgstTotal: 0,
      sgstTotal: 0,
      igstTotal: 0,
      totalTax: 0,
      roundOffTotal: 0,
      netSalesValue: 0,
      billedUnits: 0,
      freeUnits: 0,
      totalUnits: 0,
      tonnageTotal: 0,
    };

    for (const inv of invoices) {
      totals.grossSales = round2(
        totals.grossSales + Number(inv.grossAmount || round2((inv.subtotal || 0) + (inv.totalDiscount || 0)))
      );
      totals.totalDiscount = round2(totals.totalDiscount + Number(inv.totalDiscount || 0));
      totals.taxableValue = round2(totals.taxableValue + Number(inv.subtotal || 0));
      totals.cgstTotal = round2(totals.cgstTotal + Number(inv.cgstTotal || 0));
      totals.sgstTotal = round2(totals.sgstTotal + Number(inv.sgstTotal || 0));
      totals.igstTotal = round2(totals.igstTotal + Number(inv.igstTotal || 0));
      totals.totalTax = round2(totals.totalTax + Number(inv.totalTax || 0));
      totals.roundOffTotal = round2(totals.roundOffTotal + Number(inv.roundOff || 0));
      totals.netSalesValue = round2(totals.netSalesValue + Number(inv.grandTotal || 0));

      for (const item of inv.items || []) {
        const prod = productMap.get(item.productId.toString());
        const prId = prod?.principalId ? prod.principalId.toString() : 'other';
        const brandName = prId !== 'other' ? principalMap.get(prId) || 'Own Brand' : 'Own / Unassigned';
        const upc = item.unitsPerCase || prod?.unitsPerCase || 1;
        const unitLabel = prod?.unit || 'Nos';
        const mrp = Number(item.mrp || prod?.mrp || 0);

        const freeUnits = Number(item.freeUnits || 0);
        const totalUnits = Number(item.totalUnits || 0);
        const billedUnits = Math.max(0, totalUnits - freeUnits);
        const grossLine = round2(billedUnits * Number(item.rate || 0));
        const discountLine = Number(item.discountAmount ?? round2(grossLine - (item.taxableValue || 0)));
        const itemTax = round2((item.cgstAmount || 0) + (item.sgstAmount || 0) + (item.igstAmount || 0));
        const lineTonnage = 0;

        totals.schemeAmount = round2(totals.schemeAmount + freeUnits * Number(item.rate || 0));
        totals.billedUnits += billedUnits;
        totals.freeUnits += freeUnits;
        totals.totalUnits += totalUnits;
        totals.tonnageTotal += lineTonnage;

        // Product-wise aggregation
        const pKey = item.productId.toString();
        const pRow = productAgg.get(pKey) || {
          productId: pKey,
          productName: item.productName,
          sku: item.sku || prod?.sku || '',
          hsnCode: item.hsnCode,
          brandName,
          unit: unitLabel,
          unitsPerCase: upc,
          mrp,
          billedUnits: 0,
          freeUnits: 0,
          totalUnits: 0,
          tonnage: 0,
          grossSales: 0,
          discount: 0,
          taxableValue: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalTax: 0,
          netSalesValue: 0,
        };
        pRow.billedUnits += billedUnits;
        pRow.freeUnits += freeUnits;
        pRow.totalUnits += totalUnits;
        pRow.tonnage += lineTonnage;
        if (mrp > 0) pRow.mrp = mrp;
        pRow.grossSales = round2(pRow.grossSales + grossLine);
        pRow.discount = round2(pRow.discount + discountLine);
        pRow.taxableValue = round2(pRow.taxableValue + (item.taxableValue || 0));
        pRow.cgst = round2(pRow.cgst + (item.cgstAmount || 0));
        pRow.sgst = round2(pRow.sgst + (item.sgstAmount || 0));
        pRow.igst = round2(pRow.igst + (item.igstAmount || 0));
        pRow.totalTax = round2(pRow.totalTax + itemTax);
        pRow.netSalesValue = round2(pRow.netSalesValue + (item.totalAmount || 0));
        productAgg.set(pKey, pRow);

        // Brand-wise aggregation
        const bRow = brandAgg.get(prId) || {
          principalId: prId,
          brandName,
          totalUnits: 0,
          grossSales: 0,
          discount: 0,
          taxableValue: 0,
          taxAmount: 0,
          netSalesValue: 0,
        };
        bRow.totalUnits += totalUnits;
        bRow.grossSales = round2(bRow.grossSales + grossLine);
        bRow.discount = round2(bRow.discount + discountLine);
        bRow.taxableValue = round2(bRow.taxableValue + (item.taxableValue || 0));
        bRow.taxAmount = round2(bRow.taxAmount + itemTax);
        bRow.netSalesValue = round2(bRow.netSalesValue + (item.totalAmount || 0));
        brandAgg.set(prId, bRow);
      }
    }

    const productSummary = Array.from(productAgg.values())
      .map((row) => ({
        ...row,
        cases: Math.floor(row.totalUnits / Math.max(1, row.unitsPerCase)),
        looseUnits: row.totalUnits % Math.max(1, row.unitsPerCase),
      }))
      .sort((a, b) => b.netSalesValue - a.netSalesValue);

    const totalCases = productSummary.reduce((sum, r) => sum + r.cases, 0);
    const totalLoosePcs = productSummary.reduce((sum, r) => sum + r.looseUnits, 0);
    totals.totalCases = totalCases;
    totals.totalLoosePcs = totalLoosePcs;

    const brandSummary = Array.from(brandAgg.values()).sort(
      (a, b) => b.netSalesValue - a.netSalesValue
    );

    res.json({
      totals,
      productSummary,
      brandSummary,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/settle-bills
router.get('/settle-bills', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { date, beatId, salesmanId } = req.query;

    const query = {
      companyId,
      balanceDue: { $gt: 0 },
      status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
    };

    if (date) {
      const target = new Date(date);
      const start = new Date(target);
      start.setHours(0, 0, 0, 0);
      const end = new Date(target);
      end.setHours(23, 59, 59, 999);
      query.invoiceDate = { $gte: start, $lte: end };
    }
    if (beatId) query.beatId = beatId;
    if (salesmanId) query.salesmanId = salesmanId;

    const bills = await Invoice.find(query)
      .populate('shopId', 'name gstin phone creditLimit currentBalance')
      .populate('beatId', 'name code')
      .populate('salesmanId', 'name code')
      .sort({ invoiceDate: -1, createdAt: -1 });

    const totalOpenBalance = round2(bills.reduce((sum, b) => sum + (b.balanceDue || 0), 0));

    res.json({
      bills,
      summary: {
        billCount: bills.length,
        totalOpenBalance,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/daily-reports/settle & /api/reports/settle
router.get('/settle', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { date, beatId, salesmanId } = req.query;

    const query = {
      companyId,
      status: { $nin: ['CANCELLED', 'DRAFT'] },
    };

    if (date) {
      const target = new Date(date);
      const start = new Date(target);
      start.setHours(0, 0, 0, 0);
      const end = new Date(target);
      end.setHours(23, 59, 59, 999);
      query.invoiceDate = { $gte: start, $lte: end };
    }
    if (beatId) query.beatId = beatId;
    if (salesmanId) query.salesmanId = salesmanId;

    const rawBills = await Invoice.find(query)
      .populate('shopId', 'name gstin phone isTrusted creditLimit currentBalance')
      .populate('beatId', 'name areaCode')
      .populate('salesmanId', 'name employeeCode')
      .sort({ invoiceDate: -1, createdAt: -1 });

    const billIds = rawBills.map((b) => b._id);
    const payments = billIds.length
      ? await Payment.find({ companyId, invoiceId: { $in: billIds } }).select('invoiceId amount mode')
      : [];

    const payMap = new Map();
    for (const p of payments) {
      const key = p.invoiceId.toString();
      const cur = payMap.get(key) || { cash: 0, cheque: 0, online: 0 };
      if (p.mode === 'Cash') cur.cash = round2(cur.cash + p.amount);
      else if (p.mode === 'Cheque') cur.cheque = round2(cur.cheque + p.amount);
      else cur.online = round2(cur.online + p.amount);
      payMap.set(key, cur);
    }

    let unsettledCount = 0;
    let settledCount = 0;
    let totalOpenBalance = 0;

    const bills = rawBills.map((b) => {
      const obj = b.toObject();
      const pay = payMap.get(b._id.toString()) || { cash: 0, cheque: 0, online: 0 };
      const isSettled = obj.balanceDue <= 0 || obj.status === 'PAID' || Boolean(obj.settledAt);
      if (isSettled) settledCount += 1;
      else unsettledCount += 1;
      totalOpenBalance = round2(totalOpenBalance + Number(obj.balanceDue || 0));
      return {
        ...obj,
        cashPaid: pay.cash,
        chequePaid: pay.cheque,
        onlinePaid: pay.online,
        isSettled,
      };
    });

    res.json({
      bills,
      summary: {
        billCount: bills.length,
        unsettledCount,
        settledCount,
        totalOpenBalance,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/daily-reports/settle & /api/reports/settle
router.post('/settle', async (req, res, next) => {
  try {
    const companyId = req.companyId;
    const { paymentDate, settlements } = req.body;
    if (!Array.isArray(settlements) || settlements.length === 0) {
      return res.status(400).json({ message: 'At least one bill settlement is required' });
    }

    const invoiceIds = settlements.map((s) => s.invoiceId);
    if (new Set(invoiceIds.map(String)).size !== invoiceIds.length) {
      return res.status(400).json({ message: 'An invoice may appear only once in a settlement.' });
    }
    const invoices = await Invoice.find({ _id: { $in: invoiceIds }, companyId }).populate(
      'shopId',
      'name isTrusted creditLimit'
    );
    const invoiceMap = new Map(invoices.map((inv) => [inv._id.toString(), inv]));

    // Validate rows before mutating DB
    for (const row of settlements) {
      const inv = invoiceMap.get(String(row.invoiceId));
      if (!inv) {
        return res.status(404).json({ message: `Invoice not found: ${row.invoiceId}` });
      }
      if (inv.status === 'CANCELLED') {
        return res.status(409).json({ message: 'Cannot settle a cancelled invoice' });
      }
      if ([row.cash, row.cheque, row.online].some(value => value != null && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
        return res.status(400).json({ message: 'Collection amounts must be non-negative numbers.' });
      }
      const cash = Math.max(0, round2(Number(row.cash || 0)));
      const cheque = Math.max(0, round2(Number(row.cheque || 0)));
      const online = Math.max(0, round2(Number(row.online || 0)));
      const paidNow = round2(cash + cheque + online);
      if (paidNow > round2(inv.balanceDue)) {
        return res.status(400).json({
          message: `Collection (₹${paidNow}) exceeds remaining due (₹${inv.balanceDue}) on ${inv.invoiceNumber}`,
        });
      }
      const remainingCredit = Math.max(0, round2(inv.balanceDue - paidNow));
      if (
        remainingCredit > 0 &&
        inv.shopId &&
        (inv.shopId.isTrusted === false || Number(inv.shopId.creditLimit) === 0)
      ) {
        return res.status(400).json({
          message: `${inv.shopId.name} is not marked trusted for credit.`,
        });
      }
    }

    let payCount = await Payment.countDocuments({ companyId });
    const receipts = [];
    let settledCount = 0;
    let totalCollected = 0;
    let totalCredit = 0;
    const settleDateObj = paymentDate ? new Date(paymentDate) : new Date();

    for (const row of settlements) {
      const inv = invoiceMap.get(String(row.invoiceId));
      const cash = Math.max(0, round2(Number(row.cash || 0)));
      const cheque = Math.max(0, round2(Number(row.cheque || 0)));
      const online = Math.max(0, round2(Number(row.online || 0)));
      const paidNow = round2(cash + cheque + online);

      const modeEntries = [
        { mode: 'Cash', amount: cash },
        { mode: 'Cheque', amount: cheque },
        { mode: 'UPI', amount: online },
      ].filter((m) => m.amount > 0);

      for (const m of modeEntries) {
        payCount += 1;
        const receiptNumber = `RCP-${String(1000 + payCount).padStart(4, '0')}`;
        const payment = await Payment.create({
          companyId,
          receiptNumber,
          paymentDate: settleDateObj,
          shopId: inv.shopId?._id || inv.shopId,
          invoiceId: inv._id,
          amount: m.amount,
          mode: m.mode,
          notes: `Settled ${inv.invoiceNumber}`,
          recordedBy: req.user._id,
        });
        receipts.push(payment.receiptNumber);
      }

      if (paidNow > 0) {
        await Shop.updateOne(
          { _id: inv.shopId?._id || inv.shopId, companyId },
          { $inc: { currentBalance: -paidNow } }
        );
      }

      const newAmountPaid = round2(inv.amountPaid + paidNow);
      const newBalanceDue = Math.max(0, round2(inv.grandTotal - newAmountPaid));
      let newStatus = inv.status;
      if (newBalanceDue <= 0) newStatus = 'PAID';
      else if (newAmountPaid > 0) newStatus = 'PARTIAL';

      inv.amountPaid = newAmountPaid;
      inv.balanceDue = newBalanceDue;
      inv.status = newStatus;
      inv.settledAt = new Date();
      await inv.save();

      settledCount += 1;
      totalCollected = round2(totalCollected + paidNow);
      totalCredit = round2(totalCredit + newBalanceDue);
    }

    res.json({
      message: `Settled ${settledCount} bill${settledCount === 1 ? '' : 's'}`,
      settledCount,
      totalCollected,
      totalCredit,
      receipts,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/search?q=...
router.get('/search', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.json({ invoices: [], shops: [], products: [] });
    }
    const regex = new RegExp(q, 'i');
    const [invoices, shops, products] = await Promise.all([
      Invoice.find({
        companyId: req.companyId,
        $or: [{ invoiceNumber: regex }, { shopName: regex }],
      })
        .select('invoiceNumber shopName grandTotal status invoiceDate')
        .limit(5),
      Shop.find({
        companyId: req.companyId,
        $or: [{ name: regex }, { gstin: regex }, { phone: regex }],
      })
        .select('name gstin currentBalance')
        .limit(5),
      Product.find({
        companyId: req.companyId,
        $or: [{ name: regex }, { sku: regex }, { hsnCode: regex }],
      })
        .select('name sku hsnCode stockQty rate')
        .limit(5),
    ]);

    res.json({ invoices, shops, products });
  } catch (err) {
    next(err);
  }
});

export default router;
