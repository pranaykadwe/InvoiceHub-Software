import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const stockLedgerSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    type: { type: String, enum: ['INWARD', 'OUTWARD', 'ADJUSTMENT', 'RETURN'], required: true },
    quantity: { type: Number, required: true },
    quantityChange: { type: Number, required: true },
    cases: { type: Number, default: 0 },
    looseUnits: { type: Number, default: 0 },
    balanceAfter: { type: Number, required: true },
    unitCost: { type: Number, default: 0 },
    referenceType: { type: String, enum: ['INVOICE', 'PURCHASE', 'MANUAL', 'SEED'], default: 'MANUAL' },
    referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    referenceNumber: { type: String, default: '' },
    supplierName: { type: String, default: '' },
    remarks: { type: String, default: '' },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

stockLedgerSchema.index({ companyId: 1, date: -1 });

export default defineModel('StockLedger', stockLedgerSchema);
