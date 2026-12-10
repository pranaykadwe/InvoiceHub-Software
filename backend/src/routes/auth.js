import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Company from '../models/Company.js';
import { authenticate } from '../middleware/auth.js';
import { getJwtSecret } from '../utils/jwtSecret.js';

const router = express.Router();

const signToken = (user) =>
  jwt.sign(
    { userId: user._id, companyId: user.companyId, role: user.role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

const formatUserResponse = async (user) => {
  const companyIds = Array.from(
    new Set([user.companyId?.toString(), ...(user.companies || []).map((c) => c.toString())].filter(Boolean))
  );
  const companies = await Company.find({ _id: { $in: companyIds }, isActive: true }).sort({ createdAt: 1 });
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl || '',
    companyId: user.companyId,
    companies,
  };
};

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = signToken(user);
    const userData = await formatUserResponse(user);
    res.json({ token, user: userData });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  let createdCompanyId = null;
  try {
    const { name, fullName, email, password, companyName, gstin, stateCode, stateName } = req.body;
    const resolvedName = (name || fullName || '').trim();
    if (!resolvedName || !email || !password || !companyName || !gstin || !stateCode) {
      return res.status(400).json({ message: 'All fields including company details are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const company = await Company.create({
      name: companyName.trim(),
      legalName: companyName.trim(),
      gstin: gstin.trim().toUpperCase(),
      stateCode: String(stateCode).trim(),
      stateName: stateName || 'Maharashtra',
      invoicePrefix: 'INV',
      nextInvoiceSeq: 1001,
    });
    createdCompanyId = company._id;

    const user = await User.create({
      name: resolvedName,
      email: email.toLowerCase().trim(),
      password,
      role: 'admin',
      companyId: company._id,
      companies: [company._id],
    });

    const token = signToken(user);
    const userData = await formatUserResponse(user);
    res.status(201).json({ token, user: userData });
  } catch (err) {
    if (createdCompanyId) {
      await Company.deleteOne({ _id: createdCompanyId }).catch(() => {});
    }
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const userData = await formatUserResponse(req.user);
    res.json({ user: userData });
  } catch (err) {
    next(err);
  }
});

// PUT /api/auth/avatar — Save or clear user profile photo
router.put('/avatar', authenticate, async (req, res, next) => {
  try {
    const { avatarUrl } = req.body ?? {};
    if (avatarUrl !== undefined && avatarUrl !== null && typeof avatarUrl !== 'string') {
      return res.status(400).json({ message: 'avatarUrl must be a string' });
    }

    const normalized = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
    if (normalized) {
      const isValidUrl =
        normalized.startsWith('data:image/') ||
        normalized.startsWith('https://') ||
        normalized.startsWith('http://');
      if (!isValidUrl) {
        return res.status(400).json({ message: 'Invalid image format for profile photo' });
      }
      if (normalized.length > 2_000_000) {
        return res.status(400).json({ message: 'Profile photo exceeds maximum allowed size' });
      }
    }

    req.user.avatarUrl = normalized;
    await req.user.save();

    const userData = await formatUserResponse(req.user);
    res.json({ user: userData });
  } catch (err) {
    next(err);
  }
});

export default router;
