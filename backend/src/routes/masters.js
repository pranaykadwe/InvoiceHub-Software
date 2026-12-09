import express from 'express';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import Salesman from '../models/Salesman.js';
import Beat from '../models/Beat.js';
import Vehicle from '../models/Vehicle.js';
import Shop from '../models/Shop.js';
import { enrichPrincipals } from './principals.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

const cleanOptionalId = (val) => (val && String(val).trim() !== '' ? val : null);

// Helper to mount clean company-scoped CRUD for master entities
const registerCrud = ({
  path,
  Model,
  populate = '',
  defaultSort = { name: 1 },
  transformBody,
  enrichItems,
}) => {
  router.get(path, async (req, res, next) => {
    try {
      let query = Model.find({ companyId: req.companyId }).sort(defaultSort);
      if (populate) query = query.populate(populate);
      let items = await query;
      if (enrichItems) {
        items = await enrichItems(items, req.companyId);
      }
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(path, async (req, res, next) => {
    try {
      const body = transformBody ? transformBody(req.body) : req.body;
      const created = await Model.create({ ...body, companyId: req.companyId });
      let item = created;
      if (populate) {
        item = await Model.findById(created._id).populate(populate);
      }
      if (enrichItems) {
        const enriched = await enrichItems([item], req.companyId);
        item = enriched[0];
      }
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  });

  router.put(`${path}/:id`, async (req, res, next) => {
    try {
      const { companyId: _ignore, ...raw } = req.body;
      const safeBody = transformBody ? transformBody(raw) : raw;
      let query = Model.findOneAndUpdate(
        { _id: req.params.id, companyId: req.companyId },
        { $set: safeBody },
        { new: true, runValidators: true }
      );
      if (populate) query = query.populate(populate);
      let item = await query;
      if (!item) {
        return res.status(404).json({ message: 'Record not found' });
      }
      if (enrichItems) {
        const enriched = await enrichItems([item], req.companyId);
        item = enriched[0];
      }
      res.json({ item });
    } catch (err) {
      next(err);
    }
  });

  router.delete(`${path}/:id`, async (req, res, next) => {
    try {
      const deleted = await Model.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
      if (!deleted) {
        return res.status(404).json({ message: 'Record not found' });
      }
      res.json({ message: 'Deleted successfully' });
    } catch (err) {
      next(err);
    }
  });
};

registerCrud({
  path: '/products',
  Model: Product,
  populate: 'principalId',
  defaultSort: { name: 1 },
  transformBody: (body) => ({
    ...body,
    principalId: cleanOptionalId(body.principalId),
  }),
});

registerCrud({
  path: '/principals',
  Model: Principal,
  defaultSort: { code: 1, name: 1 },
  enrichItems: enrichPrincipals,
});

registerCrud({
  path: '/salesmen',
  Model: Salesman,
  populate: ['assignedBeatId', 'assignedVehicleId'],
  defaultSort: { name: 1 },
  transformBody: (body) => ({
    name: body.name,
    phone: body.phone,
    employeeCode: (body.employeeCode ?? body.code ?? '').toUpperCase(),
    email: body.email || '',
    assignedBeatId: cleanOptionalId(body.assignedBeatId),
    assignedVehicleId: cleanOptionalId(body.assignedVehicleId ?? body.vehicleId),
    status: body.status || 'Active',
  }),
});

registerCrud({
  path: '/beats',
  Model: Beat,
  populate: ['assignedSalesmanId', 'assignedVehicleId'],
  defaultSort: { name: 1 },
  transformBody: (body) => ({
    name: body.name,
    areaCode: body.areaCode ?? body.code ?? body.area ?? '',
    deliveryDay: body.deliveryDay ?? body.dayOfWeek ?? 'Daily',
    assignedSalesmanId: cleanOptionalId(body.assignedSalesmanId ?? body.salesmanId),
    assignedVehicleId: cleanOptionalId(body.assignedVehicleId),
    status: body.status || 'Active',
  }),
  enrichItems: async (beats, companyId) => {
    const counts = await Shop.aggregate([
      { $match: { companyId, beatId: { $ne: null } } },
      { $group: { _id: '$beatId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));
    return beats.map((b) => {
      const obj = b.toObject ? b.toObject() : b;
      return {
        ...obj,
        totalShops: countMap.get(obj._id.toString()) || 0,
      };
    });
  },
});

registerCrud({
  path: '/vehicles',
  Model: Vehicle,
  defaultSort: { vehicleNumber: 1 },
  transformBody: (body) => ({
    vehicleNumber: (body.vehicleNumber || '').toUpperCase(),
    vehicleType: body.vehicleType ?? body.model ?? 'Pickup Van',
    driverName: body.driverName || '',
    driverPhone: body.driverPhone || '',
    capacityCases: Number(body.capacityCases || 0),
    status: body.status || 'Active',
  }),
});

export default router;
