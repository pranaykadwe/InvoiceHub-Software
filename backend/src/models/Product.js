import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    hsnCode: { type: String, required: true, trim: true },
    gstRate: { type: Number, required: true, enum: [0, 5, 12, 18, 28], default: 18 },
    unitsPerCase: { type: Number, required: true, min: 1, default: 12 },
    rate: { type: Number, required: true, min: 0 },
    mrp: { type: Number, default: 0 },
    purchaseRate: { type: Number, default: 0 },
    stockQty: { type: Number, required: true, default: 0, min: 0 },
    stockTracked: { type: Boolean, default: null },
    minStockLevel: { type: Number, default: 24 },
    unit: { type: String, default: 'PCS', trim: true },
    principalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Principal', default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

productSchema.index({ companyId: 1, sku: 1 }, { unique: true });

export default defineModel('Product', productSchema);
