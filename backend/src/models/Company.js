import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    legalName: { type: String, trim: true, default: '' },
    tradeName: { type: String, trim: true, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    pan: { type: String, trim: true, uppercase: true, default: '' },
    fssai: { type: String, trim: true, default: '' },
    stateCode: { type: String, required: true, trim: true },
    stateName: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city: { type: String, default: '' },
    pincode: { type: String, default: '' },
    country: { type: String, default: 'India' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    website: { type: String, default: '' },
    invoicePrefix: { type: String, default: 'INV', uppercase: true, trim: true },
    nextInvoiceSeq: { type: Number, default: 1001 },
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    upiId: { type: String, default: '' },
    invoiceHeaderNote: { type: String, default: '' },
    invoiceFooterNote: { type: String, default: '' },
    signatoryLabel: { type: String, default: 'Authorized Signatory' },
    paperSize: { type: String, default: 'A4' },
    copyLabel: { type: String, default: 'Original for Recipient' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default defineModel('Company', companySchema);
