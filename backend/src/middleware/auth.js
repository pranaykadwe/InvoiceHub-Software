import { accountEnabled, showcase, viewerEmail } from '../config/hosting.js';
import { requireActivePlan } from '../services/billing.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Company from '../models/Company.js';
import { getJwtSecret } from '../utils/jwtSecret.js';

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : '';


    if (!token) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const decoded = jwt.verify(token, getJwtSecret());

    if (Boolean(decoded.showcase) !== showcase()) {
      return res.status(401).json({ message: 'Sign in to this workspace again.' });
    }
    const user = await User.findById(decoded.userId).select('-password');
    if (!accountEnabled(user) || (showcase() && user.email !== viewerEmail)) {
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
    if (!company || !company.isActive) {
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

// Explicit endpoint permissions; membership alone is not a role check.
export const requireRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) return res.status(403).json({ message: 'Your role is not permitted to perform this action.' });
  next();
};
export const inventoryRoles = requireRoles('admin', 'manager', 'staff');
export const paymentRoles = requireRoles('admin', 'manager', 'staff', 'accountant');
export const protectWrites = (guard) => (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  return guard(req, res, next);
};
