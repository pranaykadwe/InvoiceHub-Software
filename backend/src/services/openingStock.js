import StockLedger from '../models/StockLedger.js';

// Opening quantities are business history, not merely a product attribute.
// The caller's write transaction includes both product and ledger operations.
export async function recordOpeningStock(product, companyId) {
  const qty = Number(product.stockQty || 0);
  if (qty <= 0) return;
  const perCase = Math.max(1, Number(product.unitsPerCase || 1));
  await StockLedger.create({
    companyId,
    productId: product._id,
    type: 'ADJUSTMENT',
    quantity: qty,
    quantityChange: qty,
    cases: Math.floor(qty / perCase),
    looseUnits: qty % perCase,
    balanceAfter: qty,
    unitCost: Number(product.purchaseRate || 0),
    referenceType: 'MANUAL',
    referenceNumber: 'OPENING-STOCK',
    remarks: 'Opening stock on product creation',
  });
}
