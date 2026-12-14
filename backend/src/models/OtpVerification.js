import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const otpVerificationSchema = new mongoose.Schema(
  {
    phone: { type: String, trim: true, default: '' },
    email: { type: String, lowercase: true, trim: true, default: '' },
    channel: { type: String, enum: ['phone', 'email'], default: 'phone' },
    purpose: { type: String, enum: ['REGISTER', 'RESET_PASSWORD'], required: true },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpVerificationSchema.index({ phone: 1, purpose: 1, createdAt: -1 });
otpVerificationSchema.index({ email: 1, purpose: 1, createdAt: -1 });

export default defineModel('OtpVerification', otpVerificationSchema);
