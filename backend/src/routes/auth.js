import crypto from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Company from '../models/Company.js';
import OtpVerification from '../models/OtpVerification.js';
import { authenticate } from '../middleware/auth.js';
import { getJwtSecret } from '../utils/jwtSecret.js';

const router = express.Router();

let indexesSynced = false;
async function ensureUserIndexes() {
  if (indexesSynced) return;
  try {
    const indexes = await User.collection.indexes();
    const legacyEmailIdx = indexes.find(
      (idx) => idx.name === 'email_1' && !idx.partialFilterExpression && !idx.sparse
    );
    if (legacyEmailIdx) {
      await User.collection.dropIndex('email_1').catch(() => {});
    }
    await User.syncIndexes();
    indexesSynced = true;
  } catch {
    // Retry on next auth operation if DB connection isn't ready yet
  }
}

const normalizePhone = (raw) => String(raw || '').replace(/\D/g, '').slice(-10);

const isValidIndianPhone = (digits) => /^\d{10}$/.test(digits);

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp).trim()).digest('hex');

async function findUserByIdentifier(rawIdentifier) {
  const raw = String(rawIdentifier || '').trim();
  if (!raw) return null;

  const isEmail = raw.includes('@');
  if (isEmail) {
    return User.findOne({ email: raw.toLowerCase() });
  }

  const digits = normalizePhone(raw);
  if (digits) {
    const byPhone = await User.findOne({ phone: digits });
    if (byPhone) return byPhone;
  }
  return User.findOne({ email: raw.toLowerCase() });
}

async function createAndDispatchOtp({ phone = '', email = '', channel = 'phone', purpose }) {
  const otpCode = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await OtpVerification.create({
    phone: phone || '',
    email: email ? email.toLowerCase().trim() : '',
    channel,
    purpose,
    otpHash: hashOtp(otpCode),
    expiresAt,
  });

  if (channel === 'email') {
    console.log(`[OTP] Email: ${email} -> OTP: ${otpCode}`);
    return { otpCode, smsSent: false };
  }

  console.log(`[OTP] Phone: ${phone} -> OTP: ${otpCode}`);

  const fast2smsKey = (process.env.FAST2SMS_API_KEY || '').trim();
  if (fast2smsKey) {
    try {
      const smsRes = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2smsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: `Your InvoiceHub verification OTP is ${otpCode}. Valid for 5 minutes.`,
          language: 'english',
          flash: 0,
          numbers: phone,
        }),
      });
      const smsData = await smsRes.json().catch(() => ({}));
      if (!smsRes.ok || smsData?.return === false) {
        console.error('[OTP:Fast2SMS Error]', smsRes.status, smsData);
        const gatewayMsg =
          (Array.isArray(smsData?.message) ? smsData.message[0] : smsData?.message) ||
          'SMS gateway failed to send OTP';
        if (process.env.NODE_ENV !== 'production') {
          return {
            otpCode,
            smsSent: false,
            fallbackMessage: 'SMS gateway not active — using local test OTP',
          };
        }
        const err = new Error(gatewayMsg);
        err.statusCode = 502;
        throw err;
      }
      return { otpCode, smsSent: true, fallbackMessage: '' };
    } catch (gatewayErr) {
      if (gatewayErr.statusCode === 502 || process.env.NODE_ENV === 'production') {
        throw gatewayErr;
      }
      console.error('[OTP:Fast2SMS Error]', gatewayErr.message);
      return {
        otpCode,
        smsSent: false,
        fallbackMessage: 'SMS gateway not active — using local test OTP',
      };
    }
  }

  return { otpCode, smsSent: false, fallbackMessage: '' };
}

async function handleResetOtpDispatch({ identifier, rawPhone, rawEmail, requestedChannel }) {
  const user = await findUserByIdentifier(identifier || rawPhone || rawEmail);
  if (!user) {
    return { status: 404, body: { message: 'No account found with that phone number or email' } };
  }

  let channel = requestedChannel === 'email' ? 'email' : 'phone';
  if (!requestedChannel && !user.phone && user.email) {
    channel = 'email';
  }
  if (channel === 'email' && !user.email) {
    return {
      status: 400,
      body: { message: 'No email address is linked to this account. Use Phone OTP instead.' },
    };
  }
  if (channel === 'phone' && !user.phone) {
    return {
      status: 400,
      body: { message: 'No phone number is linked to this account. Use Email OTP instead.' },
    };
  }

  const { otpCode, smsSent, fallbackMessage } = await createAndDispatchOtp({
    phone: user.phone || '',
    email: user.email || '',
    channel,
    purpose: 'RESET_PASSWORD',
  });

  return {
    status: 200,
    body: {
      success: true,
      message: smsSent
        ? 'OTP sent to your mobile number'
        : fallbackMessage || 'OTP generated (Local Mode)',
      channel,
      hasEmail: Boolean(user.email),
      hasPhone: Boolean(user.phone),
      phone: user.phone || '',
      email: user.email || '',
      ...(smsSent ? {} : { devOtp: otpCode }),
    },
  };
}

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
    phone: user.phone || '',
    email: user.email || '',
    isPhoneVerified: Boolean(user.isPhoneVerified),
    role: user.role,
    avatarUrl: user.avatarUrl || '',
    companyId: user.companyId,
    companies,
  };
};

// POST /api/auth/send-otp
router.post('/send-otp', async (req, res, next) => {
  try {
    await ensureUserIndexes();
    const {
      phone: rawPhone,
      email: rawEmail,
      identifier,
      purpose = 'REGISTER',
      channel: requestedChannel,
    } = req.body ?? {};

    const cleanPurpose = purpose === 'RESET_PASSWORD' ? 'RESET_PASSWORD' : 'REGISTER';
    const normPhone = normalizePhone(rawPhone || (identifier && !String(identifier).includes('@') ? identifier : ''));
    const normEmail = String(rawEmail || (identifier && String(identifier).includes('@') ? identifier : ''))
      .trim()
      .toLowerCase();

    if (cleanPurpose === 'REGISTER') {
      if (!isValidIndianPhone(normPhone)) {
        return res.status(400).json({ message: 'Please enter a valid 10-digit mobile number' });
      }
      const existingPhone = await User.findOne({ phone: normPhone });
      if (existingPhone) {
        return res.status(409).json({ message: 'An account with this phone number already exists' });
      }
      if (normEmail) {
        const existingEmail = await User.findOne({ email: normEmail });
        if (existingEmail) {
          return res.status(409).json({ message: 'An account with this email already exists' });
        }
      }

      const { otpCode, smsSent, fallbackMessage } = await createAndDispatchOtp({
        phone: normPhone,
        email: normEmail,
        channel: 'phone',
        purpose: 'REGISTER',
      });

      return res.json({
        success: true,
        message: smsSent
          ? 'OTP sent to your mobile number'
          : fallbackMessage || 'OTP generated (Local Mode)',
        channel: 'phone',
        ...(smsSent ? {} : { devOtp: otpCode }),
      });
    }

    // RESET_PASSWORD
    const result = await handleResetOtpDispatch({
      identifier,
      rawPhone: normPhone,
      rawEmail: normEmail,
      requestedChannel,
    });
    return res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res, next) => {
  try {
    const { phone: rawPhone, email: rawEmail, otp, purpose = 'REGISTER' } = req.body ?? {};
    const normPhone = normalizePhone(rawPhone);
    const normEmail = String(rawEmail || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ message: 'Please enter a valid 6-digit OTP' });
    }

    const filter = {
      purpose: purpose === 'RESET_PASSWORD' ? 'RESET_PASSWORD' : 'REGISTER',
      expiresAt: { $gt: new Date() },
      verifiedAt: null,
    };
    if (normPhone) filter.phone = normPhone;
    else if (normEmail) filter.email = normEmail;
    else return res.status(400).json({ message: 'Phone number or email is required' });

    const record = await OtpVerification.findOne(filter).sort({ createdAt: -1 });
    if (!record || record.otpHash !== hashOtp(cleanOtp)) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    record.verifiedAt = new Date();
    await record.save();
    res.json({ verified: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { identifier, email, phone, password } = req.body ?? {};
    const rawId = String(identifier || email || phone || '').trim();
    if (!rawId || !password) {
      return res.status(400).json({ message: 'Phone number or email and password are required' });
    }

    const user = await findUserByIdentifier(rawId);
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid phone/email or password' });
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
    await ensureUserIndexes();
    const { name, fullName, phone: rawPhone, email: rawEmail, password, companyName, gstin, stateCode, stateName, otp } =
      req.body ?? {};
    const resolvedName = String(name || fullName || '').trim();
    const normPhone = normalizePhone(rawPhone);
    const normEmail = String(rawEmail || '').trim().toLowerCase();

    if (!resolvedName || !companyName || !gstin || !stateCode || !password) {
      return res.status(400).json({ message: 'All required company and account fields must be filled' });
    }
    if (!isValidIndianPhone(normPhone)) {
      return res.status(400).json({ message: 'Please enter a valid 10-digit phone number' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const existingPhone = await User.findOne({ phone: normPhone });
    if (existingPhone) {
      return res.status(409).json({ message: 'An account with this phone number already exists' });
    }
    if (normEmail) {
      const existingEmail = await User.findOne({ email: normEmail });
      if (existingEmail) {
        return res.status(409).json({ message: 'An account with this email already exists' });
      }
    }

    // Verify 6-digit phone OTP (either passed directly or verified within last 10 mins via /verify-otp)
    const cleanOtp = String(otp || '').trim();
    let otpRecord = null;
    if (cleanOtp) {
      if (!/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({ message: 'Please enter a valid 6-digit OTP' });
      }
      otpRecord = await OtpVerification.findOne({
        phone: normPhone,
        purpose: 'REGISTER',
        expiresAt: { $gt: new Date() },
        verifiedAt: null,
      }).sort({ createdAt: -1 });
      if (!otpRecord || otpRecord.otpHash !== hashOtp(cleanOtp)) {
        return res.status(400).json({ message: 'Invalid or expired phone OTP' });
      }
    } else {
      otpRecord = await OtpVerification.findOne({
        phone: normPhone,
        purpose: 'REGISTER',
        verifiedAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) },
      }).sort({ createdAt: -1 });
      if (!otpRecord) {
        return res.status(400).json({ message: 'Phone OTP verification is required' });
      }
    }

    const company = await Company.create({
      name: String(companyName).trim(),
      legalName: String(companyName).trim(),
      gstin: String(gstin).trim().toUpperCase(),
      stateCode: String(stateCode).trim(),
      stateName: stateName || 'Maharashtra',
      invoicePrefix: 'INV',
      nextInvoiceSeq: 1001,
    });
    createdCompanyId = company._id;

    const user = await User.create({
      name: resolvedName,
      phone: normPhone,
      ...(normEmail ? { email: normEmail } : {}),
      isPhoneVerified: true,
      password,
      role: 'admin',
      companyId: company._id,
      companies: [company._id],
    });

    if (!otpRecord.verifiedAt) {
      otpRecord.verifiedAt = new Date();
      await otpRecord.save();
    }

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

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { identifier, phone: rawPhone, email: rawEmail, channel: requestedChannel } = req.body ?? {};
    const result = await handleResetOtpDispatch({
      identifier,
      rawPhone,
      rawEmail,
      requestedChannel,
    });
    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res, next) => {
  try {
    const { identifier, phone: rawPhone, email: rawEmail, channel: requestedChannel, otp, newPassword, password } =
      req.body ?? {};
    const resolvedPassword = newPassword || password;
    const cleanOtp = String(otp || '').trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ message: 'Please enter a valid 6-digit OTP' });
    }
    if (!resolvedPassword || String(resolvedPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long' });
    }

    const user = await findUserByIdentifier(identifier || rawPhone || rawEmail);
    if (!user) {
      return res.status(404).json({ message: 'Account not found' });
    }

    const channel = requestedChannel === 'email' ? 'email' : 'phone';
    const otpQuery = {
      purpose: 'RESET_PASSWORD',
      expiresAt: { $gt: new Date() },
      verifiedAt: null,
      ...(channel === 'email' ? { email: user.email } : { phone: user.phone }),
    };

    const record = await OtpVerification.findOne(otpQuery).sort({ createdAt: -1 });
    if (!record || record.otpHash !== hashOtp(cleanOtp)) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    user.password = resolvedPassword;
    if (channel === 'phone') user.isPhoneVerified = true;
    await user.save();

    record.verifiedAt = new Date();
    await record.save();

    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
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
