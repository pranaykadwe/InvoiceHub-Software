export const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

/**
 * Computes GST line items, CGST/SGST vs IGST split, HSN summary, and totals.
 * Supports freeUnits (stock deducted, not billed), per-line discountAmount or discountPercent,
 * and optional invoice-level pre-GST discount (invoiceDiscountType: NONE | AMOUNT | PERCENT).
 */
export const calculateInvoiceTotals = ({
  companyStateCode,
  shopStateCode,
  rawItems,
  productMap,
  invoiceDiscountType = 'NONE',
  invoiceDiscountValue = 0,
}) => {
  const isIntraState = String(companyStateCode).trim() === String(shopStateCode).trim();
  const supplyType = isIntraState ? 'INTRA_STATE' : 'INTER_STATE';

  let grossAmount = 0;
  let totalLineDiscount = 0;
  const preLines = [];

  for (const item of rawItems) {
    const product = productMap.get(String(item.productId));
    if (!product) {
      throw new Error(`Product not found: ${item.productId}`);
    }

    const unitsPerCase = Number(product.unitsPerCase || 1);
    const cases = Math.max(0, Number(item.cases || 0));
    const looseUnits = Math.max(0, Number(item.looseUnits || 0));
    const freeUnits = Math.max(0, Number(item.freeUnits || 0));
    const billedUnits = cases * unitsPerCase + looseUnits;
    const totalUnits = billedUnits + freeUnits;

    if (totalUnits <= 0) {
      throw new Error(`Total quantity must be greater than 0 for ${product.name}`);
    }

    const mrp = item.mrp !== undefined && item.mrp !== '' ? Number(item.mrp) : Number(product.mrp || 0);
    const rate = item.rate !== undefined && item.rate !== '' ? Number(item.rate) : Number(product.rate);
    const lineGross = round2(billedUnits * rate);

    let lineDiscount = 0;
    let discountPercent = 0;
    if (item.discountAmount !== undefined && item.discountAmount !== '' && Number(item.discountAmount) > 0) {
      lineDiscount = Math.min(lineGross, round2(Number(item.discountAmount)));
      discountPercent = lineGross > 0 ? round2((lineDiscount / lineGross) * 100) : 0;
    } else {
      discountPercent = Math.min(100, Math.max(0, Number(item.discountPercent || 0)));
      lineDiscount = round2((lineGross * discountPercent) / 100);
    }

    const afterLineDiscount = round2(lineGross - lineDiscount);
    const gstRate =
      item.gstRate !== undefined && item.gstRate !== '' ? Number(item.gstRate) : Number(product.gstRate || 0);

    grossAmount = round2(grossAmount + lineGross);
    totalLineDiscount = round2(totalLineDiscount + lineDiscount);

    preLines.push({
      product,
      unitsPerCase,
      mrp,
      cases,
      looseUnits,
      freeUnits,
      billedUnits,
      totalUnits,
      rate,
      discountPercent,
      lineDiscount,
      afterLineDiscount,
      gstRate,
    });
  }

  const baseForInvoiceDisc = round2(grossAmount - totalLineDiscount);
  let invoiceDiscountAmount = 0;
  if (invoiceDiscountType === 'AMOUNT') {
    invoiceDiscountAmount = Math.min(baseForInvoiceDisc, Math.max(0, round2(Number(invoiceDiscountValue || 0))));
  } else if (invoiceDiscountType === 'PERCENT') {
    const pct = Math.min(100, Math.max(0, Number(invoiceDiscountValue || 0)));
    invoiceDiscountAmount = round2((baseForInvoiceDisc * pct) / 100);
  }

  const totalDiscount = round2(totalLineDiscount + invoiceDiscountAmount);

  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  const hsnMap = new Map();
  const calculatedItems = [];

  for (const pl of preLines) {
    const shareOfInvoiceDisc =
      baseForInvoiceDisc > 0 && invoiceDiscountAmount > 0
        ? round2((pl.afterLineDiscount / baseForInvoiceDisc) * invoiceDiscountAmount)
        : 0;
    const taxableValue = Math.max(0, round2(pl.afterLineDiscount - shareOfInvoiceDisc));

    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (isIntraState) {
      cgstRate = pl.gstRate / 2;
      sgstRate = pl.gstRate / 2;
      cgstAmount = round2((taxableValue * cgstRate) / 100);
      sgstAmount = round2((taxableValue * sgstRate) / 100);
    } else {
      igstRate = pl.gstRate;
      igstAmount = round2((taxableValue * igstRate) / 100);
    }

    const lineTax = round2(cgstAmount + sgstAmount + igstAmount);
    const totalAmount = round2(taxableValue + lineTax);

    subtotal = round2(subtotal + taxableValue);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);

    const hsnKey = `${pl.product.hsnCode}_${pl.gstRate}`;
    const existingHsn = hsnMap.get(hsnKey) || {
      hsnCode: pl.product.hsnCode,
      gstRate: pl.gstRate,
      taxableValue: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
    };

    existingHsn.taxableValue = round2(existingHsn.taxableValue + taxableValue);
    existingHsn.cgstAmount = round2(existingHsn.cgstAmount + cgstAmount);
    existingHsn.sgstAmount = round2(existingHsn.sgstAmount + sgstAmount);
    existingHsn.igstAmount = round2(existingHsn.igstAmount + igstAmount);
    existingHsn.totalTax = round2(existingHsn.totalTax + lineTax);
    hsnMap.set(hsnKey, existingHsn);

    calculatedItems.push({
      productId: pl.product._id,
      productName: pl.product.name,
      sku: pl.product.sku,
      hsnCode: pl.product.hsnCode,
      unitsPerCase: pl.unitsPerCase,
      mrp: pl.mrp,
      cases: pl.cases,
      looseUnits: pl.looseUnits,
      freeUnits: pl.freeUnits,
      totalUnits: pl.totalUnits,
      rate: pl.rate,
      discountPercent: pl.discountPercent,
      discountAmount: pl.lineDiscount,
      taxableValue,
      gstRate: pl.gstRate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      totalAmount,
    });
  }

  const totalTax = round2(cgstTotal + sgstTotal + igstTotal);
  const exactTotal = round2(subtotal + totalTax);
  const grandTotal = Math.round(exactTotal);
  const roundOff = round2(grandTotal - exactTotal);

  return {
    supplyType,
    items: calculatedItems,
    hsnSummary: Array.from(hsnMap.values()),
    grossAmount,
    subtotal,
    totalDiscount,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalTax,
    roundOff,
    grandTotal,
  };
};
