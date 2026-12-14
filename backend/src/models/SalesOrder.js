import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const salesOrderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    hsnCode: { type: String, required: true },
    unitsPerCase: { type: Number, default: 1 },
    cases: { type: Number, default: 0, min: 0 },
    looseUnits: { type: Number, default: 0, min: 0 },
    totalUnits: { type: Number, required: true, min: 1 },
    rate: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
  },
  { _id: false }
);

const salesOrderSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    orderNumber: { type: String, required: true, trim: true },
    orderDate: { type: Date, default: Date.now },
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    salesmanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Salesman', default: null },
    beatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Beat', default: null },
    principalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Principal', default: null },
    items: [salesOrderItemSchema],
    subtotal: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['PENDING', 'CONVERTED', 'APPROVED', 'REJECTED', 'CANCELLED'],
      default: 'PENDING',
    },
    convertedInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

salesOrderSchema.index({ companyId: 1, orderNumber: 1 }, { unique: true });

export default defineModel('SalesOrder', salesOrderSchema);
