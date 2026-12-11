import express from 'express';
import mongoose from 'mongoose';
import Company from '../models/Company.js';
import User from '../models/User.js';
import Invoice from '../models/Invoice.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import { requireActivePlan } from '../services/billing.js';
import { authenticate } from '../middleware/auth.js';
import { round2 } from '../utils/gstCalculator.js';

const router = express.Router();

router.use(authenticate);

// GET /api/companies
router.get('/', async (req, res, next) => {
  try {
    const companyIds = Array.from(
      new Set(
        [req.user.companyId?.toString(), ...(req.user.companies || []).map((c) => c.toString())].filter(
          Boolean
        )
      )
    );
    const objectIds = companyIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const [companies, invoiceStats, shopStats, productStats, users] = await Promise.all([
      Company.find({ _id: { $in: objectIds } }).sort({ createdAt: 1 }),
      Invoice.aggregate([
        { $match: { companyId: { $in: objectIds }, status: { $ne: 'CANCELLED' } } },
        {
          $group: {
            _id: '$companyId',
            invoicesCount: { $sum: 1 },
            billedAmount: { $sum: '$grandTotal' },
          },
        },
      ]),
      Shop.aggregate([
        { $match: { companyId: { $in: objectIds }, isActive: { $ne: false } } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ]),
      Product.aggregate([
        { $match: { companyId: { $in: objectIds }, isActive: { $ne: false } } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ]),
      User.find({
        $or: [{ companyId: { $in: objectIds } }, { companies: { $in: objectIds } }],
      }).select('companyId companies'),
    ]);

    const invMap = new Map(invoiceStats.map((s) => [s._id.toString(), s]));
    const shopMap = new Map(shopStats.map((s) => [s._id.toString(), s.count]));
    const prodMap = new Map(productStats.map((s) => [s._id.toString(), s.count]));

    const userCountMap = new Map();
    for (const u of users) {
      const assignedSet = new Set(
        [u.companyId?.toString(), ...(u.companies || []).map((c) => c.toString())].filter(Boolean)
      );
      for (const cid of assignedSet) {
        userCountMap.set(cid, (userCountMap.get(cid) || 0) + 1);
      }
    }

    const enriched = companies.map((c) => {
      const obj = c.toObject();
      const cid = obj._id.toString();
      const inv = invMap.get(cid);
      return {
        ...obj,
        invoicesCount: inv?.invoicesCount || 0,
        billedAmount: round2(inv?.billedAmount || 0),
        shopsCount: shopMap.get(cid) || 0,
        productsCount: prodMap.get(cid) || 0,
        usersCount: userCountMap.get(cid) || 1,
      };
    });

    const totals = {
      companiesCount: enriched.length,
      totalInvoices: enriched.reduce((sum, c) => sum + c.invoicesCount, 0),
      totalBilled: round2(enriched.reduce((sum, c) => sum + c.billedAmount, 0)),
    };

    res.json({ companies: enriched, totals });
  } catch (err) {
    next(err);
  }
});

// GET /api/companies/:id
router.get('/:id', async (req, res, next) => {
  try {
    const allowedIds = new Set([
      req.user.companyId?.toString(),
      ...(req.user.companies || []).map((c) => c.toString()),
    ]);
    if (!allowedIds.has(req.params.id)) {
      return res.status(403).json({ message: 'Access denied for this company' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid company ID' });
    }
    const compId = new mongoose.Types.ObjectId(req.params.id);

    const [company, invoicesCount, shopsCount, productsCount, users] = await Promise.all([
      Company.findById(compId),
      Invoice.countDocuments({ companyId: compId, status: { $ne: 'CANCELLED' } }),
      Shop.countDocuments({ companyId: compId, isActive: { $ne: false } }),
      Product.countDocuments({ companyId: compId, isActive: { $ne: false } }),
      User.find({ $or: [{ companyId: compId }, { companies: compId }] })
        .select('name email role isActive')
        .sort({ name: 1 }),
    ]);

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    res.json({
      company: {
        ...company.toObject(),
        invoicesCount,
        shopsCount,
        productsCount,
        usersCount: users.length || 1,
      },
      users,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/companies/:id/users — assign existing or create user for company
router.post('/:id/users', async (req, res, next) => {
  try {
    const allowedIds = new Set([
      req.user.companyId?.toString(),
      ...(req.user.companies || []).map((c) => c.toString()),
    ]);
    if (!allowedIds.has(req.params.id)) {
      return res.status(403).json({ message: 'Access denied for this company' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid company ID' });
    }
    const compId = new mongoose.Types.ObjectId(req.params.id);
    await requireActivePlan(compId);
    if (req.user.role !== 'admin') return res.status(403).json({ message: 'Only workspace administrators can manage users' });
    const { name, email, role = 'staff', password } = req.body;
    if (!email || !String(email).trim()) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const validRole = ['admin', 'manager', 'accountant', 'staff', 'salesman'].includes(
      String(role).toLowerCase()
    )
      ? String(role).toLowerCase()
      : 'staff';

    let user = await User.findOne({ email: normalizedEmail });
    if (user) {
      await User.updateOne(
        { _id: user._id },
        { $addToSet: { companies: compId } }
      );
      user = await User.findById(user._id).select('name email role isActive');
      return res.status(200).json({ user, assigned: true });
    }

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Name is required for a new user' });
    }

    user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: password && password.length >= 6 ? password : 'password123',
      role: validRole,
      companyId: compId,
      companies: [compId],
    });

    res.status(201).json({
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
      },
      assigned: false,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/companies
router.post('/', async (req, res, next) => {
  try {
    const {
      name,
      legalName,
      gstin,
      stateCode,
      stateName,
      address,
      city,
      pincode,
      phone,
      email,
      invoicePrefix,
      bankName,
      accountNumber,
      ifscCode,
    } = req.body;

    if (!name || !gstin || !stateCode || !stateName) {
      return res.status(400).json({ message: 'Name, GSTIN, State Code, and State Name are required' });
    }

    const company = await Company.create({
      name: name.trim(),
      legalName: legalName || name.trim(),
      gstin: gstin.trim().toUpperCase(),
      stateCode: String(stateCode).trim(),
      stateName: stateName.trim(),
      address: address || '',
      city: city || '',
      pincode: pincode || '',
      phone: phone || '',
      email: email || '',
      invoicePrefix: (invoicePrefix || 'INV').toUpperCase(),
      nextInvoiceSeq: 1001,
      bankName: bankName || '',
      accountNumber: accountNumber || '',
      ifscCode: ifscCode || '',
    });

    await User.updateOne(
      { _id: req.user._id },
      { $addToSet: { companies: company._id } }
    );

    res.status(201).json({ company });
  } catch (err) {
    next(err);
  }
});

// PUT /api/companies/:id
router.put('/:id', async (req, res, next) => {
  try {
    const allowedIds = new Set([
      req.user.companyId?.toString(),
      ...(req.user.companies || []).map((c) => c.toString()),
    ]);
    if (!allowedIds.has(req.params.id)) {
      return res.status(403).json({ message: 'Access denied for this company' });
    }

    await requireActivePlan(req.params.id);
    const { _id: _ignoreId, ...safeUpdate } = req.body;
    const updated = await Company.findByIdAndUpdate(
      req.params.id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Company not found' });
    }
    res.json({ company: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
