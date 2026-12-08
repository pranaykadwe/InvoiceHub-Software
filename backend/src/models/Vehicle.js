import mongoose from 'mongoose';

const vehicleSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    vehicleNumber: { type: String, required: true, trim: true, uppercase: true },
    vehicleType: { type: String, trim: true, default: 'Pickup Van' },
    driverName: { type: String, trim: true, default: '' },
    driverPhone: { type: String, trim: true, default: '' },
    capacityCases: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

export default mongoose.model('Vehicle', vehicleSchema);
