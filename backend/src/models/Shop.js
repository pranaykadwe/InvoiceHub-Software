import mongoose from 'mongoose';

const shopSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    ownerName: { type: String, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    stateCode: { type: String, required: true, trim: true },
    stateName: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    beatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Beat', default: null },
    creditLimit: { type: Number, default: 50000, min: 0 },
    currentBalance: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Shop', shopSchema);
