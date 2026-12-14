import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const stockInwardItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    sku: { type: String, default: '' },
    hsnCode: { type: String, default: '' },
    unitsPerCase: { type: Number, default: 1 },
    batchNotes: { type: String, default: '' },
    cases: { type: Number, default: 0, min: 0 },
    looseUnits: { type: Number, default: 0, min: 0 },
    billedUnits: { type: Number, default: 0, min: 0 },
    freePieces: { type: Number, default: 0, min: 0 },
    totalUnits: { type: Number, required: true, min: 1 },
    purchaseRate: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, default: 0 },
    taxableValue: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    lineTotal: { type: Number, default: 0 },
  },
  { _id: false }
);

const stockInwardSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    inwardNumber: { type: String, required: true, trim: true },
    supplierInvoiceNumber: { type: String, trim: true, default: '' },
    principalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Principal', default: null },
    supplierName: { type: String, trim: true, default: '' },
    inwardDate: { type: Date, default: Date.now },
    items: [stockInwardItemSchema],
    totalItems: { type: Number, default: 0 },
    totalCases: { type: Number, default: 0 },
    totalLooseUnits: { type: Number, default: 0 },
    totalFreePieces: { type: Number, default: 0 },
    totalUnits: { type: Number, default: 0 },
    subtotal: { type: Number, default: 0 },
    totalTax: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    remarks: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    enteredByName: { type: String, default: '' },
    reversedAt: { type: Date, default: null },
    reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

stockInwardSchema.index({ companyId: 1, inwardDate: -1 });

export default defineModel('StockInward', stockInwardSchema);
