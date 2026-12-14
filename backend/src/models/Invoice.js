import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const invoiceItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    sku: { type: String, default: '' },
    hsnCode: { type: String, required: true },
    unitsPerCase: { type: Number, default: 1 },
    mrp: { type: Number, default: 0 },
    cases: { type: Number, default: 0, min: 0 },
    looseUnits: { type: Number, default: 0, min: 0 },
    freeUnits: { type: Number, default: 0, min: 0 },
    totalUnits: { type: Number, required: true, min: 1 },
    rate: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxableValue: { type: Number, required: true },
    gstRate: { type: Number, required: true },
    cgstRate: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstRate: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstRate: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
  },
  { _id: false }
);

const hsnSummarySchema = new mongoose.Schema(
  {
    hsnCode: { type: String, required: true },
    gstRate: { type: Number, required: true },
    taxableValue: { type: Number, required: true },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalTax: { type: Number, required: true },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    invoiceNumber: { type: String, required: true, trim: true },
    invoiceDate: { type: Date, default: Date.now },
    dueDate: { type: Date },
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    shopName: { type: String, required: true },
    shopGstin: { type: String, default: '' },
    shopStateCode: { type: String, required: true },
    shopAddress: { type: String, default: '' },
    supplyType: { type: String, enum: ['INTRA_STATE', 'INTER_STATE'], required: true },
    salesmanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Salesman', default: null },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    beatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Beat', default: null },
    principalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Principal', default: null },
    salesOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', default: null },
    transportMode: { type: String, default: '' },
    ewayBillNo: { type: String, default: '' },
    invoiceDiscountType: { type: String, enum: ['NONE', 'AMOUNT', 'PERCENT'], default: 'NONE' },
    invoiceDiscountValue: { type: Number, default: 0 },
    grossAmount: { type: Number, default: 0 },
    items: [invoiceItemSchema],
    hsnSummary: [hsnSummarySchema],
    subtotal: { type: Number, required: true },
    totalDiscount: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    totalTax: { type: Number, required: true },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },
    amountPaid: { type: Number, default: 0 },
    balanceDue: { type: Number, required: true },
    settledAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['PAID', 'PARTIAL', 'UNPAID', 'OVERDUE', 'CANCELLED', 'DRAFT'],
      default: 'UNPAID',
    },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    creatorName: { type: String, default: '' },
    activities: [
      {
        action: { type: String, required: true },
        actorName: { type: String, default: '' },
        note: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

invoiceSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ companyId: 1, invoiceDate: -1 });

export default defineModel('Invoice', invoiceSchema);
