export const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

/**
 * Computes GST line items, CGST/SGST vs IGST split, HSN summary, and totals.
 */
export const calculateInvoiceTotals = ({ companyStateCode, shopStateCode, rawItems, productMap }) => {
  const isIntraState = String(companyStateCode).trim() === String(shopStateCode).trim();
  const supplyType = isIntraState ? 'INTRA_STATE' : 'INTER_STATE';

  let subtotal = 0;
  let totalDiscount = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const hsnMap = new Map();
  const calculatedItems = [];

  for (const item of rawItems) {
    const product = productMap.get(String(item.productId));
    if (!product) {
      throw new Error(`Product not found: ${item.productId}`);
    }

    const unitsPerCase = Number(product.unitsPerCase || 1);
    const cases = Math.max(0, Number(item.cases || 0));
    const looseUnits = Math.max(0, Number(item.looseUnits || 0));
    const totalUnits = cases * unitsPerCase + looseUnits;

    if (totalUnits <= 0) {
      throw new Error(`Total quantity must be greater than 0 for ${product.name}`);
    }

    const rate = item.rate !== undefined && item.rate !== '' ? Number(item.rate) : Number(product.rate);
    const discountPercent = Math.min(100, Math.max(0, Number(item.discountPercent || 0)));
    const grossAmount = round2(totalUnits * rate);
    const discountAmount = round2((grossAmount * discountPercent) / 100);
    const taxableValue = round2(grossAmount - discountAmount);
    const gstRate = Number(product.gstRate || 0);

    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (isIntraState) {
      cgstRate = gstRate / 2;
      sgstRate = gstRate / 2;
      cgstAmount = round2((taxableValue * cgstRate) / 100);
      sgstAmount = round2((taxableValue * sgstRate) / 100);
    } else {
      igstRate = gstRate;
      igstAmount = round2((taxableValue * igstRate) / 100);
    }

    const lineTax = round2(cgstAmount + sgstAmount + igstAmount);
    const totalAmount = round2(taxableValue + lineTax);

    subtotal = round2(subtotal + taxableValue);
    totalDiscount = round2(totalDiscount + discountAmount);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);

    const hsnKey = `${product.hsnCode}_${gstRate}`;
    const existingHsn = hsnMap.get(hsnKey) || {
      hsnCode: product.hsnCode,
      gstRate,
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
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      hsnCode: product.hsnCode,
      unitsPerCase,
      cases,
      looseUnits,
      totalUnits,
      rate,
      discountPercent,
      taxableValue,
      gstRate,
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
