import { reserveInvoice, releaseInvoice } from './billing.js';
import Company from '../models/Company.js';
import Product from '../models/Product.js';
import Shop from '../models/Shop.js';
import Invoice from '../models/Invoice.js';
import StockLedger from '../models/StockLedger.js';
import SalesOrder from '../models/SalesOrder.js';
import Principal from '../models/Principal.js';
import { calculateInvoiceTotals, round2 } from '../utils/gstCalculator.js';

/**
 * Atomically creates a GST Invoice, deducts product stock (with conditional update & rollback),
 * increments Shop.currentBalance, logs StockLedger entries, and optionally marks a SalesOrder converted.
 */
export const createInvoiceAtomic = async ({
  companyId,
  shopId,
  items: rawItems,
  invoiceDate,
  dueDate,
  salesmanId = null,
  vehicleId = null,
  beatId = null,
  principalId = null,
  salesOrderId = null,
  transportMode = '',
  ewayBillNo = '',
  invoiceDiscountType = 'NONE',
  invoiceDiscountValue = 0,
  notes = '',
  createdBy = null,
  creatorName = '',
}) => {
  if (!rawItems || !Array.isArray(rawItems) || rawItems.length === 0) {
    const err = new Error('At least one line item is required');
    err.statusCode = 400;
    throw err;
  }

  const company = await Company.findById(companyId);
  if (!company) {
    const err = new Error('Company not found');
    err.statusCode = 404;
    throw err;
  }

  const shop = await Shop.findOne({ _id: shopId, companyId });
  if (!shop) {
    const err = new Error('Shop not found for this company');
    err.statusCode = 404;
    throw err;
  }

  const productIds = rawItems.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds }, companyId });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let computed;
  try {
    computed = calculateInvoiceTotals({
      companyStateCode: company.stateCode,
      shopStateCode: shop.stateCode,
      rawItems,
      productMap,
      invoiceDiscountType,
      invoiceDiscountValue,
    });
  } catch (calcErr) {
    calcErr.statusCode = 400;
    throw calcErr;
  }

  // Atomically deduct stock for each product; roll back previous deductions if any item fails
  const reservation = await reserveInvoice(companyId);
  let invoiceSaved = false;
  const deducted = [];
  try {
    for (const line of computed.items) {
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: line.productId,
          companyId,
          stockQty: { $gte: line.totalUnits },
        },
        { $inc: { stockQty: -line.totalUnits } },
        { new: true }
      );

      if (!updatedProduct) {
        const prod = productMap.get(line.productId.toString());
        const available = prod ? prod.stockQty : 0;
        const err = new Error(
          `Insufficient stock for ${line.productName}. Required: ${line.totalUnits}, Available: ${available}`
        );
        err.statusCode = 400;
        throw err;
      }

      deducted.push({
        productId: line.productId,
        totalUnits: line.totalUnits,
        cases: line.cases,
        looseUnits: line.looseUnits,
        balanceAfter: updatedProduct.stockQty,
        unitCost: updatedProduct.purchaseRate || line.rate,
      });
    }

    // Atomically increment invoice sequence on Company
    const updatedCompany = await Company.findOneAndUpdate(
      { _id: companyId },
      { $inc: { nextInvoiceSeq: 1 } },
      { new: false }
    );
    const seq = updatedCompany?.nextInvoiceSeq || 1001;
    const prefix = updatedCompany?.invoicePrefix || 'INV';
    const invoiceNumber = `${prefix}-${String(seq).padStart(4, '0')}`;

    const invDate = invoiceDate ? new Date(invoiceDate) : new Date();
    const calcDueDate = dueDate
      ? new Date(dueDate)
      : new Date(invDate.getTime() + 15 * 24 * 60 * 60 * 1000);

    const invoice = await Invoice.create({
      companyId,
      invoiceNumber,
      invoiceDate: invDate,
      dueDate: calcDueDate,
      shopId: shop._id,
      shopName: shop.name,
      shopGstin: shop.gstin || '',
      shopStateCode: shop.stateCode,
      shopAddress: [shop.address, shop.city].filter(Boolean).join(', '),
      supplyType: computed.supplyType,
      salesmanId: salesmanId || null,
      vehicleId: vehicleId || null,
      beatId: beatId || shop.beatId || null,
      principalId: principalId || null,
      salesOrderId: salesOrderId || null,
      transportMode: transportMode || '',
      ewayBillNo: ewayBillNo || '',
      invoiceDiscountType: invoiceDiscountType || 'NONE',
      invoiceDiscountValue: Number(invoiceDiscountValue || 0),
      grossAmount: computed.grossAmount,
      items: computed.items,
      hsnSummary: computed.hsnSummary,
      subtotal: computed.subtotal,
      totalDiscount: computed.totalDiscount,
      cgstTotal: computed.cgstTotal,
      sgstTotal: computed.sgstTotal,
      igstTotal: computed.igstTotal,
      totalTax: computed.totalTax,
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      amountPaid: 0,
      balanceDue: round2(computed.grandTotal),
      status: 'UNPAID',
      notes,
      createdBy,
      creatorName: creatorName || 'Admin',
      activities: [
        {
          action: 'Invoice created',
          actorName: creatorName || 'Admin',
          note: `Generated ${invoiceNumber}`,
          timestamp: new Date(),
        },
      ],
    });

    invoiceSaved = true;

    // Increment Shop currentBalance
    await Shop.updateOne({ _id: shop._id, companyId }, { $inc: { currentBalance: computed.grandTotal } });

    // Log StockLedger movements
    const ledgerDocs = deducted.map((d) => ({
      companyId,
      productId: d.productId,
      type: 'OUTWARD',
      quantity: d.totalUnits,
      quantityChange: -d.totalUnits,
      cases: d.cases,
      looseUnits: d.looseUnits,
      balanceAfter: d.balanceAfter,
      unitCost: d.unitCost,
      referenceType: 'INVOICE',
      referenceId: invoice._id,
      referenceNumber: invoice.invoiceNumber,
      remarks: `Billed to ${shop.name}`,
      date: invDate,
    }));
    await StockLedger.insertMany(ledgerDocs);

    // Increment Principal nextInvoiceNo if principalId is attached
    if (principalId) {
      const principalDoc = await Principal.findOne({ _id: principalId, companyId }).select(
        'nextInvoiceNo'
      );
      if (principalDoc) {
        if (
          principalDoc.nextInvoiceNo == null ||
          typeof principalDoc.nextInvoiceNo !== 'number' ||
          Number.isNaN(principalDoc.nextInvoiceNo)
        ) {
          const existingCount = await Invoice.countDocuments({
            companyId,
            principalId,
            status: { $ne: 'CANCELLED' },
          });
          await Principal.updateOne(
            { _id: principalId, companyId },
            { $set: { nextInvoiceNo: Math.max(2, (existingCount || 0) + 1) } }
          );
        } else {
          await Principal.updateOne({ _id: principalId, companyId }, { $inc: { nextInvoiceNo: 1 } });
        }
      }
    }

    // Mark SalesOrder converted if applicable
    if (salesOrderId) {
      await SalesOrder.updateOne(
        { _id: salesOrderId, companyId },
        { $set: { status: 'CONVERTED', convertedInvoiceId: invoice._id } }
      );
    }

    return invoice;
  } catch (err) {
    // A saved invoice consumes its quota even if later bookkeeping fails.
    if (invoiceSaved) throw err;
    await releaseInvoice(reservation);
    // Compensating rollback for any stock already deducted
    for (const d of deducted) {
      await Product.updateOne({ _id: d.productId, companyId }, { $inc: { stockQty: d.totalUnits } });
    }
    throw err;
  }
};
