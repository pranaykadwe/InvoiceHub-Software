import express from 'express';
import Principal from '../models/Principal.js';
import Product from '../models/Product.js';
import Invoice from '../models/Invoice.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

export const enrichPrincipals = async (principals, companyId) => {
  const [products, invoices] = await Promise.all([
    Product.find({ companyId }).select('principalId'),
    Invoice.find({ companyId, status: { $nin: ['CANCELLED', 'DRAFT'] } }).select(
      'principalId items.productId invoiceNumber'
    ),
  ]);

  const productCountMap = new Map();
  const prodToPrincipal = new Map();
  for (const prod of products) {
    if (prod.principalId) {
      const prId = prod.principalId.toString();
      prodToPrincipal.set(prod._id.toString(), prId);
      productCountMap.set(prId, (productCountMap.get(prId) || 0) + 1);
    }
  }

  const invoiceCountMap = new Map();
  for (const inv of invoices) {
    let prId = inv.principalId ? inv.principalId.toString() : null;
    if (!prId && inv.items?.length) {
      const firstPid = inv.items[0].productId?.toString();
      prId = firstPid ? prodToPrincipal.get(firstPid) : null;
    }
    if (prId) {
      invoiceCountMap.set(prId, (invoiceCountMap.get(prId) || 0) + 1);
    }
  }

  return principals.map((p) => {
    const obj = p.toObject ? p.toObject() : p;
    const idStr = obj._id.toString();
    const productsCount = productCountMap.get(idStr) || 0;
    const invoicesCount = invoiceCountMap.get(idStr) || 0;
    const storedNext =
      obj.nextInvoiceNo !== undefined && obj.nextInvoiceNo !== null
        ? Number(obj.nextInvoiceNo)
        : null;
    const nextInvoiceNo = storedNext !== null && storedNext >= 1 ? storedNext : invoicesCount + 1;

    return {
      ...obj,
      productsCount,
      invoicesCount,
      nextInvoiceNo,
    };
  });
};

// GET /api/principals (supports ?_company= via requireCompanyScope)
router.get('/', async (req, res, next) => {
  try {
    let raw = await Principal.find({ companyId: req.companyId }).sort({ code: 1, name: 1 });

    // Automatically seed default principal for newly registered companies with 0 principals
    if (raw.length === 0 && req.company) {
      const seeded = await Principal.create({
        companyId: req.companyId,
        code: '001',
        name: req.company.name,
        isActive: true,
      });
      raw = [seeded];
    }

    const principals = await enrichPrincipals(raw, req.companyId);
    res.json({ principals });
  } catch (err) {
    next(err);
  }
});

// POST /api/principals
router.post('/', async (req, res, next) => {
  try {
    const {
      code = '',
      name,
      nextInvoiceNo = 1,
      isActive,
      status,
      gstin = '',
      contactPerson = '',
      phone = '',
      email = '',
      address = '',
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Principal name is required' });
    }

    const resolvedActive =
      isActive !== undefined
        ? Boolean(isActive)
        : status !== undefined
        ? String(status).toUpperCase() !== 'INACTIVE'
        : true;

    const created = await Principal.create({
      companyId: req.companyId,
      code: String(code || '').trim().toUpperCase(),
      name: String(name).trim(),
      nextInvoiceNo: Math.max(1, Number(nextInvoiceNo || 1)),
      isActive: resolvedActive,
      gstin: String(gstin || '').trim().toUpperCase(),
      contactPerson,
      phone,
      email,
      address,
    });

    const [principal] = await enrichPrincipals([created], req.companyId);
    res.status(201).json({ principal });
  } catch (err) {
    next(err);
  }
});

// PUT /api/principals/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { companyId: _ignore, ...raw } = req.body;
    const update = {};
    if (raw.code !== undefined) update.code = String(raw.code || '').trim().toUpperCase();
    if (raw.name !== undefined) update.name = String(raw.name || '').trim();
    if (raw.nextInvoiceNo !== undefined) {
      update.nextInvoiceNo = Math.max(1, Number(raw.nextInvoiceNo || 1));
    }
    if (raw.isActive !== undefined) {
      update.isActive = Boolean(raw.isActive);
    } else if (raw.status !== undefined) {
      update.isActive = String(raw.status).toUpperCase() !== 'INACTIVE';
    }
    if (raw.gstin !== undefined) update.gstin = String(raw.gstin || '').trim().toUpperCase();
    if (raw.contactPerson !== undefined) update.contactPerson = raw.contactPerson;
    if (raw.phone !== undefined) update.phone = raw.phone;
    if (raw.email !== undefined) update.email = raw.email;
    if (raw.address !== undefined) update.address = raw.address;

    const updated = await Principal.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Principal not found' });
    }

    const [principal] = await enrichPrincipals([updated], req.companyId);
    res.json({ principal });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/principals/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await Principal.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!existing) {
      return res.status(404).json({ message: 'Principal not found' });
    }

    const [linkedProducts, linkedInvoices] = await Promise.all([
      Product.countDocuments({ companyId: req.companyId, principalId: existing._id }),
      Invoice.countDocuments({ companyId: req.companyId, principalId: existing._id }),
    ]);
    if (linkedProducts > 0 || linkedInvoices > 0) {
      return res.status(400).json({
        message: 'Cannot delete a principal linked to products or invoices. Mark it Inactive instead.',
      });
    }

    await Principal.deleteOne({ _id: existing._id, companyId: req.companyId });
    res.json({ message: 'Principal deleted successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
