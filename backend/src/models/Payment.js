import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    receiptNumber: { type: String, required: true, trim: true },
    paymentDate: { type: Date, default: Date.now },
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    mode: { type: String, enum: ['Cash', 'UPI', 'Bank', 'Cheque'], required: true },
    referenceNumber: { type: String, default: '' },
    notes: { type: String, default: '' },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

paymentSchema.index({ companyId: 1, paymentDate: -1 });

export default defineModel('Payment', paymentSchema);
