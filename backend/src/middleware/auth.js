import { requireActivePlan } from '../services/billing.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Company from '../models/Company.js';
import { getJwtSecret } from '../utils/jwtSecret.js';

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const queryToken = req.query?.token ? String(req.query.token) : '';
    const token =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : queryToken;

    if (!token) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const decoded = jwt.verify(token, getJwtSecret());

    const user = await User.findById(decoded.userId).select('-password');
    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid or inactive user' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

/**
 * Multi-tenant company isolation middleware.
 * Reads `x-company-id` header (or falls back to user's default companyId),
 * validates user access, and attaches req.companyId & req.company.
 */
export const requireCompanyScope = async (req, res, next) => {
  try {
    const requestedCompanyId =
      req.headers['x-company-id'] || req.query?._company || req.user.companyId?.toString();
    if (!requestedCompanyId) {
      return res.status(400).json({ message: 'Active company ID (x-company-id) is required' });
    }

    const allowedIds = new Set([
      req.user.companyId?.toString(),
      ...(req.user.companies || []).map((id) => id.toString()),
    ]);

    if (!allowedIds.has(requestedCompanyId.toString())) {
      return res.status(403).json({ message: 'Access denied for this company' });
    }

    const company = await Company.findById(requestedCompanyId);
    if (!company) {
      return res.status(404).json({ message: 'Active company not found' });
    }

    req.companyId = company._id;
    req.company = company;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      try { await requireActivePlan(req.companyId); } catch (error) { return next(error); }
    }
    next();
  } catch (err) {
    return res.status(400).json({ message: 'Invalid x-company-id header' });
  }
};
