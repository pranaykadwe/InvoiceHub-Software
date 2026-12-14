import { defineModel } from '../storage/model.js';
import mongoose from 'mongoose';

const beatSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    areaCode: { type: String, trim: true, default: '' },
    deliveryDay: {
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Daily'],
      default: 'Daily',
    },
    assignedSalesmanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Salesman', default: null },
    assignedVehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

export default defineModel('Beat', beatSchema);
