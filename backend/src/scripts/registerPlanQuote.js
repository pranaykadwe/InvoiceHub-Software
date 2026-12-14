import { connectDB, closeDB } from '../config/db.js';
import 'dotenv/config';
import mongoose from 'mongoose';
import Company from '../models/Company.js';
import PlanPayment, { plans } from '../models/PlanPayment.js';

// Register a merchant-created payment link before sharing it with the customer.
async function register() {
  const [id, start, end] = process.argv.slice(2);
  if (!/^plink_[A-Za-z0-9]+$/.test(id || '') || ![start, end].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d || ''))) {
    throw new Error('Usage: node src/scripts/registerPlanQuote.js plink_ID YYYY-MM-DD YYYY-MM-DD (end exclusive, India time)');
  }
  function midnight(value) {
    if (new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value) throw new Error('Invalid service date');
    return new Date(value + 'T00:00:00+05:30');
  }
  const startsAt = midnight(start);
  const endsAt = midnight(end);
  if (startsAt >= endsAt || endsAt <= new Date()) throw new Error('Check the service dates');
  const { DATABASE_URL, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
  if (!DATABASE_URL || !RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) throw new Error('Configure the merchant API keys and DATABASE_URL first');
  const basic = Buffer.from(RAZORPAY_KEY_ID + ':' + RAZORPAY_KEY_SECRET).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/payment_links/' + id, { headers: { Authorization: 'Basic ' + basic } });
  if (!response.ok) throw new Error('Merchant payment link lookup failed with HTTP ' + response.status);
  const link = await response.json();
  const { invoicehub_company_id: companyId, invoicehub_plan: plan } = link.notes || {};
  if (!mongoose.isObjectIdOrHexString(companyId) || !Object.hasOwn(plans, plan)) throw new Error('Set valid invoicehub_company_id and invoicehub_plan notes on the merchant link');
  const url = new URL(link.short_url);
  if (url.protocol !== 'https:' || link.id !== id || link.status !== 'created' || link.currency !== 'INR' ||
      link.accept_partial || !Number.isSafeInteger(link.amount) || link.amount <= 0) throw new Error('An unpaid, single-payment INR link is required');
  await connectDB();
  if (!await Company.exists({ _id: companyId })) throw new Error('Company does not exist');
  const quote = { _id: id, companyId, plan, startsAt, endsAt, amountPaise: link.amount, checkoutUrl: url.href,
    linkExpiresAt: link.expire_by ? new Date(link.expire_by * 1000) : null };
  // An existing link cannot be reassigned or given a different service term.
  await PlanPayment.updateOne({ _id: id, companyId, plan, startsAt, endsAt, amountPaise: link.amount },
    { $setOnInsert: quote }, { upsert: true, runValidators: true });
  console.log('Quote registered. It is available in the company administrator’s profile.');
}
try { await register(); } catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await closeDB(); }
