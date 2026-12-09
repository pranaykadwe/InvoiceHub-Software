import express from 'express';
import Product from '../models/Product.js';
import Principal from '../models/Principal.js';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireCompanyScope);

const cleanOptionalId = (val) => (val && String(val).trim() !== '' ? val : null);

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const { search, principalId, status } = req.query;
    const query = { companyId: req.companyId };
    if (principalId) query.principalId = principalId;
    if (status === 'ACTIVE') query.isActive = true;
    else if (status === 'INACTIVE') query.isActive = false;

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { sku: regex }, { hsnCode: regex }];
    }

    const [products, principals] = await Promise.all([
      Product.find(query).populate('principalId', 'name code').sort({ name: 1 }),
      Principal.find({ companyId: req.companyId }).select('name code').sort({ name: 1 }),
    ]);

    res.json({ products, principals });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, companyId: req.companyId }).populate(
      'principalId',
      'name code'
    );
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// POST /api/products
router.post('/', async (req, res, next) => {
  try {
    const body = {
      ...req.body,
      companyId: req.companyId,
      principalId: cleanOptionalId(req.body.principalId),
    };
    const created = await Product.create(body);
    const product = await Product.findById(created._id).populate('principalId', 'name code');
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { companyId: _ignore, ...raw } = req.body;
    const safeBody = {
      ...raw,
      principalId: raw.principalId !== undefined ? cleanOptionalId(raw.principalId) : undefined,
    };
    if (safeBody.principalId === undefined) delete safeBody.principalId;

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: safeBody },
      { new: true, runValidators: true }
    ).populate('principalId', 'name code');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/products/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
    if (!deleted) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
