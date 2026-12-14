import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

export const plans = Object.freeze({
  Starter: { name: 'Starter', monthlyPrice: 799, daily: 100, monthly: 3000 },
  Growth: { name: 'Growth', monthlyPrice: 1499, daily: 300, monthly: 9000 },
  Scale: { name: 'Scale', monthlyPrice: 2499, daily: 500, monthly: 15000 },
});

// Only Foremark's quote importer and the payment provider write this collection.
const schema = new mongoose.Schema({
  _id: { type: String, required: true }, // Merchant payment link ID
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  plan: { type: String, required: true, enum: Object.keys(plans) },
  amountPaise: { type: Number, min: 1, required: true },
  checkoutUrl: { type: String, required: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  linkExpiresAt: Date,
  status: { type: String, enum: ['pending', 'paid', 'expired', 'cancelled'], default: 'pending' },
  paidAt: Date,
  receipt: String,
}, { timestamps: true });
schema.index({ companyId: 1, status: 1, startsAt: -1, endsAt: 1 });
export default defineModel('PlanPayment', schema);
