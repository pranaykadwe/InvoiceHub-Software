import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const salesmanSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    employeeCode: { type: String, trim: true, uppercase: true, default: '' },
    email: { type: String, default: '' },
    assignedBeatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Beat', default: null },
    assignedVehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

export default defineModel('Salesman', salesmanSchema);
