import express from 'express';
import Salesman from '../models/Salesman.js';
import Beat from '../models/Beat.js';
import Vehicle from '../models/Vehicle.js';
import Shop from '../models/Shop.js';
import Invoice from '../models/Invoice.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const cleanOptionalId = (val) => (val && String(val).trim() !== '' ? val : null);

const normalizeStatus = (val) => {
  if (val === undefined || val === null) return undefined;
  const upper = String(val).trim().toUpperCase();
  return upper === 'INACTIVE' ? 'Inactive' : 'Active';
};

const getInvoiceCountMap = async (companyId, fieldName) => {
  const counts = await Invoice.aggregate([
    {
      $match: {
        companyId,
        [fieldName]: { $ne: null },
        status: { $nin: ['CANCELLED', 'DRAFT'] },
      },
    },
    { $group: { _id: `$${fieldName}`, count: { $sum: 1 } } },
  ]);
  return new Map(counts.map((c) => [String(c._id), Number(c.count || 0)]));
};

export const enrichSalesmen = async (salesmen, companyId) => {
  const countMap = await getInvoiceCountMap(companyId, 'salesmanId');
  return salesmen.map((s) => {
    const obj = s.toObject ? s.toObject() : s;
    return {
      ...obj,
      code: obj.employeeCode || obj.code || '',
      invoicesCount: countMap.get(obj._id.toString()) || 0,
    };
  });
};

export const enrichBeats = async (beats, companyId) => {
  const [shopCounts, invCountMap] = await Promise.all([
    Shop.aggregate([
      { $match: { companyId, beatId: { $ne: null } } },
      { $group: { _id: '$beatId', count: { $sum: 1 } } },
    ]),
    getInvoiceCountMap(companyId, 'beatId'),
  ]);
  const shopCountMap = new Map(shopCounts.map((c) => [c._id.toString(), c.count]));
  return beats.map((b) => {
    const obj = b.toObject ? b.toObject() : b;
    const idStr = obj._id.toString();
    return {
      ...obj,
      code: obj.areaCode || obj.code || '',
      totalShops: shopCountMap.get(idStr) || 0,
      invoicesCount: invCountMap.get(idStr) || 0,
    };
  });
};

export const enrichVehicles = async (vehicles, companyId) => {
  const countMap = await getInvoiceCountMap(companyId, 'vehicleId');
  return vehicles.map((v) => {
    const obj = v.toObject ? v.toObject() : v;
    return {
      ...obj,
      name: obj.vehicleNumber || '',
      code: obj.code || '',
      invoicesCount: countMap.get(obj._id.toString()) || 0,
    };
  });
};

const createEntityRouter = ({
  Model,
  invoiceField,
  populate = '',
  defaultSort = { name: 1 },
  buildCreatePayload,
  buildUpdatePayload,
  enrichFn,
  entityLabel,
}) => {
  const router = express.Router();
  router.use(authenticate, requireCompanyScope);

  router.get('/', async (req, res, next) => {
    try {
      let query = Model.find({ companyId: req.companyId }).sort(defaultSort);
      if (populate) query = query.populate(populate);
      const raw = await query;
      const items = await enrichFn(raw, req.companyId);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const payload = buildCreatePayload(req.body);
      const created = await Model.create({ ...payload, companyId: req.companyId });
      let item = created;
      if (populate) item = await Model.findById(created._id).populate(populate);
      const [enriched] = await enrichFn([item], req.companyId);
      res.status(201).json({ item: enriched });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const { companyId: _ignore, ...raw } = req.body;
      const update = buildUpdatePayload(raw);
      let query = Model.findOneAndUpdate(
        { _id: req.params.id, companyId: req.companyId },
        { $set: update },
        { new: true, runValidators: true }
      );
      if (populate) query = query.populate(populate);
      const updated = await query;
      if (!updated) {
        return res.status(404).json({ message: `${entityLabel} not found` });
      }
      const [enriched] = await enrichFn([updated], req.companyId);
      res.json({ item: enriched });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const existing = await Model.findOne({ _id: req.params.id, companyId: req.companyId });
      if (!existing) {
        return res.status(404).json({ message: `${entityLabel} not found` });
      }
      const linkedInvoices = await Invoice.countDocuments({
        companyId: req.companyId,
        [invoiceField]: existing._id,
        status: { $nin: ['CANCELLED', 'DRAFT'] },
      });
      if (linkedInvoices > 0) {
        return res.status(400).json({
          message: `Cannot delete ${entityLabel.toLowerCase()} with ${linkedInvoices} existing invoice(s). Deactivate instead.`,
        });
      }
      await Model.deleteOne({ _id: existing._id, companyId: req.companyId });
      res.json({ message: `${entityLabel} deleted successfully` });
    } catch (err) {
      next(err);
    }
  });

  return router;
};

export const salesmenRouter = createEntityRouter({
  Model: Salesman,
  invoiceField: 'salesmanId',
  populate: ['assignedBeatId', 'assignedVehicleId'],
  defaultSort: { name: 1 },
  entityLabel: 'Salesman',
  enrichFn: enrichSalesmen,
  buildCreatePayload: (body) => ({
    name: String(body.name || '').trim(),
    phone: String(body.phone || '').trim(),
    employeeCode: String(body.employeeCode ?? body.code ?? '').trim().toUpperCase(),
    email: body.email || '',
    assignedBeatId: cleanOptionalId(body.assignedBeatId),
    assignedVehicleId: cleanOptionalId(body.assignedVehicleId ?? body.vehicleId),
    status: normalizeStatus(body.status) || 'Active',
  }),
  buildUpdatePayload: (body) => {
    const u = {};
    if (body.name !== undefined) u.name = String(body.name || '').trim();
    if (body.phone !== undefined) u.phone = String(body.phone || '').trim();
    if (body.employeeCode !== undefined || body.code !== undefined) {
      u.employeeCode = String(body.employeeCode ?? body.code ?? '').trim().toUpperCase();
    }
    if (body.email !== undefined) u.email = body.email;
    if (body.assignedBeatId !== undefined) u.assignedBeatId = cleanOptionalId(body.assignedBeatId);
    if (body.assignedVehicleId !== undefined || body.vehicleId !== undefined) {
      u.assignedVehicleId = cleanOptionalId(body.assignedVehicleId ?? body.vehicleId);
    }
    if (body.status !== undefined) u.status = normalizeStatus(body.status);
    return u;
  },
});

// POST /api/salesmen/import — Bulk CSV/Excel import scoped to active company
salesmenRouter.post('/import', async (req, res, next) => {
  try {
    const rawRows = Array.isArray(req.body) ? req.body : req.body?.rows;
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ message: 'No salesman rows provided for import' });
    }

    const [beats, existingSalesmen] = await Promise.all([
      Beat.find({ companyId: req.companyId }),
      Salesman.find({ companyId: req.companyId }),
    ]);

    const normalizePhone = (val) => {
      const str = String(val || '').trim();
      if (!str) return '';
      const digits = str.replace(/\D/g, '');
      return digits || str.toLowerCase();
    };

    const existingPhones = new Set();
    const existingNames = new Set();
    for (const s of existingSalesmen) {
      const p = normalizePhone(s.phone);
      if (p) existingPhones.add(p);
      if (s.name) existingNames.add(s.name.trim().toLowerCase());
    }

    let imported = 0;
    let skipped = 0;
    const errors = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const row = rawRows[i] || {};
      const name = String(row.name ?? '').trim();
      const phone = String(row.phone ?? '').trim();
      const code = String(row.code ?? row.employeeCode ?? '').trim().toUpperCase();
      const beatName = String(row.beatName ?? row.beat ?? '').trim();
      const statusRaw = String(row.status ?? 'Active').trim().toLowerCase();
      const status = statusRaw === 'inactive' ? 'Inactive' : 'Active';

      if (!name) {
        skipped += 1;
        errors.push({ row: i + 1, reason: 'Missing salesman name' });
        continue;
      }

      const normPhone = normalizePhone(phone);
      const lowerName = name.toLowerCase();
      if ((normPhone && existingPhones.has(normPhone)) || existingNames.has(lowerName)) {
        skipped += 1;
        errors.push({ row: i + 1, reason: `Duplicate salesman (${name}${phone ? ` / ${phone}` : ''})` });
        continue;
      }

      const matchedBeat = beatName
        ? beats.find(
            (b) =>
              (b.name && b.name.toLowerCase() === beatName.toLowerCase()) ||
              (b.areaCode && b.areaCode.toLowerCase() === beatName.toLowerCase())
          )
        : null;

      await Salesman.create({
        companyId: req.companyId,
        name,
        phone,
        employeeCode: code,
        assignedBeatId: matchedBeat?._id || null,
        status,
      });

      if (normPhone) existingPhones.add(normPhone);
      existingNames.add(lowerName);
      imported += 1;
    }

    res.json({ imported, skipped, errors });
  } catch (err) {
    next(err);
  }
});

export const beatsRouter = createEntityRouter({
  Model: Beat,
  invoiceField: 'beatId',
  populate: ['assignedSalesmanId', 'assignedVehicleId'],
  defaultSort: { name: 1 },
  entityLabel: 'Beat',
  enrichFn: enrichBeats,
  buildCreatePayload: (body) => ({
    name: String(body.name || '').trim(),
    areaCode: String(body.areaCode ?? body.code ?? body.area ?? '').trim().toUpperCase(),
    deliveryDay: body.deliveryDay ?? body.dayOfWeek ?? 'Daily',
    assignedSalesmanId: cleanOptionalId(body.assignedSalesmanId ?? body.salesmanId),
    assignedVehicleId: cleanOptionalId(body.assignedVehicleId),
    status: normalizeStatus(body.status) || 'Active',
  }),
  buildUpdatePayload: (body) => {
    const u = {};
    if (body.name !== undefined) u.name = String(body.name || '').trim();
    if (body.areaCode !== undefined || body.code !== undefined || body.area !== undefined) {
      u.areaCode = String(body.areaCode ?? body.code ?? body.area ?? '').trim().toUpperCase();
    }
    if (body.deliveryDay !== undefined || body.dayOfWeek !== undefined) {
      u.deliveryDay = body.deliveryDay ?? body.dayOfWeek;
    }
    if (body.assignedSalesmanId !== undefined || body.salesmanId !== undefined) {
      u.assignedSalesmanId = cleanOptionalId(body.assignedSalesmanId ?? body.salesmanId);
    }
    if (body.assignedVehicleId !== undefined) {
      u.assignedVehicleId = cleanOptionalId(body.assignedVehicleId);
    }
    if (body.status !== undefined) u.status = normalizeStatus(body.status);
    return u;
  },
});

export const vehiclesRouter = createEntityRouter({
  Model: Vehicle,
  invoiceField: 'vehicleId',
  defaultSort: { vehicleNumber: 1 },
  entityLabel: 'Vehicle',
  enrichFn: enrichVehicles,
  buildCreatePayload: (body) => ({
    code: String(body.code || '').trim().toUpperCase(),
    vehicleNumber: String(body.vehicleNumber ?? body.name ?? '').trim(),
    vehicleType: body.vehicleType ?? body.model ?? 'Pickup Van',
    driverName: body.driverName || '',
    driverPhone: body.driverPhone || '',
    capacityCases: Number(body.capacityCases || 0),
    status: normalizeStatus(body.status) || 'Active',
  }),
  buildUpdatePayload: (body) => {
    const u = {};
    if (body.code !== undefined) u.code = String(body.code || '').trim().toUpperCase();
    if (body.vehicleNumber !== undefined || body.name !== undefined) {
      u.vehicleNumber = String(body.vehicleNumber ?? body.name ?? '').trim();
    }
    if (body.vehicleType !== undefined || body.model !== undefined) {
      u.vehicleType = body.vehicleType ?? body.model;
    }
    if (body.driverName !== undefined) u.driverName = body.driverName;
    if (body.driverPhone !== undefined) u.driverPhone = body.driverPhone;
    if (body.capacityCases !== undefined) u.capacityCases = Number(body.capacityCases || 0);
    if (body.status !== undefined) u.status = normalizeStatus(body.status);
    return u;
  },
});
