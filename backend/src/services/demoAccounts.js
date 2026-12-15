import { createHash, randomBytes } from 'node:crypto';
import { database } from '../config/postgres.js';
import { demo } from '../config/hosting.js';
import User from '../models/User.js';
import Company from '../models/Company.js';
import PlanPayment, { plans } from '../models/PlanPayment.js';

const digest = value => createHash('sha256').update(value).digest('hex');
const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }); };
function account(input) {
  if (!demo()) fail('Unavailable', 404);
  const email = String(input.email || '').toLowerCase().trim();
  if (email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email === 'admin@invoicehub.in') {
    fail('Enter a valid email address.');
  }
  const password = input.password;
  if (typeof password !== 'string' || password.trim().length < 10 || Buffer.byteLength(password) > 72) {
    fail('Use at least 10 characters and at most 72 bytes for your password.');
  }
  return { email, password };
}

// Each slot is fixed-size and scoped to this database. Unknown addresses cannot
// create new rate-limit records. Never store attempted passwords or addresses.
export async function checkLoginRate(identifier) {
  const { rows } = await database().query(`
    UPDATE invoicehub_demo.access_keys
    SET attempts = CASE WHEN window_end <= now() THEN 1 ELSE attempts + 1 END,
        window_end = CASE WHEN window_end <= now() THEN now() + interval '5 minutes' ELSE window_end END
    WHERE user_id = (SELECT _id FROM invoicehub_demo.users WHERE email = $1)
    RETURNING attempts`, [identifier.toLowerCase()]);
  if (rows[0]?.attempts > 40) fail('Too many sign-in attempts. Try again in five minutes.', 429);
}

export async function sessionValid(id, started) {
  if (!Number.isSafeInteger(started)) return false;
  const { rowCount } = await database().query(
    'SELECT 1 FROM invoicehub_demo.access_keys WHERE user_id=$1 AND revoked_before <= $2',
    [String(id), started]);
  return rowCount === 1;
}

// Both operations are wrapped in writeRoute. Consuming the invitation,
// provisioning the account and allocating a plan must commit together.
export async function registerCompany(input) {
  const { email, password } = account(input);
  const name = String(input.name || '').trim();
  const companyName = String(input.companyName || '').trim();
  const stateCode = String(input.stateCode || '').trim();
  const stateName = String(input.stateName || '').trim();
  if (!name || !companyName || !stateName || !/^\d{2}$/.test(stateCode) ||
      [name, companyName, stateName].some(value => value.length > 90)) fail('Enter a name, company and state.');
  const invite = digest(String(input.invite || '').trim());
  const { rows: [entry] } = await database().query(`
    UPDATE invoicehub_demo.invitations SET redeemed_at=now()
    WHERE hash=$1 AND redeemed_at IS NULL AND expires_at>now() RETURNING plan`, [invite]);
  if (!entry) fail('This invitation is invalid, expired or already used.', 403);
  if (await User.findOne({ email })) fail('This email already has an account. Sign in instead.', 409);
  const company = await Company.create({ name: companyName, legalName: companyName,
    stateCode, stateName, email, invoicePrefix: 'INV', nextInvoiceSeq: 1001 });
  const user = await User.create({ name, email, password, role: 'admin',
    isPhoneVerified: false, companyId: company._id, companies: [company._id] });
  const recoveryKey = randomBytes(20).toString('base64url');
  await database().query('INSERT INTO invoicehub_demo.access_keys(user_id,hash) VALUES ($1,$2)',
    [String(user._id), digest(recoveryKey)]);
  const plan = plans[entry.plan];
  const now = new Date();
  await PlanPayment.create({ _id: 'trial-' + company._id, companyId: company._id,
    plan: entry.plan, amountPaise: plan.monthlyPrice * 100, status: 'paid',
    paidAt: now, startsAt: now, endsAt: new Date(+now + 30 * 86400000),
    receipt: 'DEMO-TRIAL', checkoutUrl: 'https://example.invalid/demo' });
  return { recoveryKey, plan: entry.plan };
}

export async function recoverAccount(input) {
  const { email, password } = account(input);
  const recoveryKey = randomBytes(20).toString('base64url');
  const { rowCount } = await database().query(`
    UPDATE invoicehub_demo.access_keys SET hash=$1, revoked_before=$2, attempts=0
      WHERE hash=$3 AND user_id = (SELECT _id FROM invoicehub_demo.users WHERE email=$4)`,
    [digest(recoveryKey), Date.now(), digest(String(input.recoveryKey || '').trim()), email]);
  if (!rowCount) fail('The recovery key and email do not match.', 403);
  const user = await User.findOne({ email });
  user.password = password;
  await user.save();
  return { recoveryKey };
}
