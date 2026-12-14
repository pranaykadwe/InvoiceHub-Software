import express from 'express';
import Product from '../models/Product.js';
import { recordOpeningStock } from '../services/openingStock.js';
import Principal from '../models/Principal.js';
import Salesman from '../models/Salesman.js';
import Beat from '../models/Beat.js';
import Vehicle from '../models/Vehicle.js';
import Shop from '../models/Shop.js';
import { enrichPrincipals } from './principals.js';
import { enrichSalesmen, enrichBeats, enrichVehicles } from './logistics.js';
import { authenticate, requireCompanyScope, protectWrites, inventoryRoles } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);
router.use('/products', protectWrites(inventoryRoles));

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
      if (Model === Product) await recordOpeningStock(created, req.companyId);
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
      if (Model === Product) {
        const current = await Product.findOne({ _id: req.params.id, companyId: req.companyId });
        if (!current) return res.status(404).json({ message: 'Record not found' });
        if ((raw.stockQty !== undefined && Number(raw.stockQty) !== Number(current.stockQty || 0)) ||
            (raw.stockTracked !== undefined && raw.stockTracked !== current.stockTracked)) {
          return res.status(409).json({ message: 'Use a stock adjustment or stock inward to change inventory.' });
        }
        delete raw.stockQty;
        delete raw.stockTracked;
      }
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
      // Products retain invoice and stock history even through this legacy alias.
      const deleted = Model === Product
        ? await Model.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, { $set: { isActive: false } }, { new: true })
        : await Model.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
      if (!deleted) {
        return res.status(404).json({ message: 'Record not found' });
      }
      res.json({ message: Model === Product ? 'Product archived' : 'Deleted successfully' });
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
  enrichItems: enrichSalesmen,
  transformBody: (body) => ({
    name: body.name,
    phone: body.phone || '',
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
    areaCode: (body.areaCode ?? body.code ?? body.area ?? '').toUpperCase(),
    deliveryDay: body.deliveryDay ?? body.dayOfWeek ?? 'Daily',
    assignedSalesmanId: cleanOptionalId(body.assignedSalesmanId ?? body.salesmanId),
    assignedVehicleId: cleanOptionalId(body.assignedVehicleId),
    status: body.status || 'Active',
  }),
  enrichItems: enrichBeats,
});

registerCrud({
  path: '/vehicles',
  Model: Vehicle,
  defaultSort: { vehicleNumber: 1 },
  enrichItems: enrichVehicles,
  transformBody: (body) => ({
    code: (body.code || '').toUpperCase(),
    vehicleNumber: body.vehicleNumber ?? body.name ?? '',
    vehicleType: body.vehicleType ?? body.model ?? 'Pickup Van',
    driverName: body.driverName || '',
    driverPhone: body.driverPhone || '',
    capacityCases: Number(body.capacityCases || 0),
    status: body.status || 'Active',
  }),
});

export default router;
