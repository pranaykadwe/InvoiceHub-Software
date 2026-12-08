import express from 'express';
import Company from '../models/Company.js';
import User from '../models/User.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

// GET /api/companies
router.get('/', async (req, res, next) => {
  try {
    const companyIds = Array.from(
      new Set([req.user.companyId?.toString(), ...(req.user.companies || []).map((c) => c.toString())].filter(Boolean))
    );
    const companies = await Company.find({ _id: { $in: companyIds } }).sort({ createdAt: 1 });
    res.json({ companies });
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

    const updated = await Company.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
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
