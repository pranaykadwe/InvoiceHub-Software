import mongoose from 'mongoose';
import PlanPayment, { plans } from '../models/PlanPayment.js';

const usageSchema = new mongoose.Schema({
  _id: String, // One atomic counter per company and calendar month
  total: { type: Number, default: 0 },
  days: { type: Map, of: Number },
});
export const InvoiceUsage = mongoose.model('InvoiceUsage', usageSchema);

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});
export function usageKey(companyId, now) {
  const parts = Object.fromEntries(calendar.formatToParts(now).map(p => [p.type, p.value]));
  return { id: companyId + '/' + parts.year + '-' + parts.month, day: parts.day };
}

function activePayment(companyId, now) {
  return PlanPayment.findOne({ companyId, status: 'paid', startsAt: { $lte: now }, endsAt: { $gt: now } })
    .sort({ startsAt: -1, paidAt: -1, _id: -1 }).lean();
}

function blocked(code, message) {
  return Object.assign(new Error(message), { billingCode: code, statusCode: code === 'PLAN_REQUIRED' ? 402 : 409 });
}
const noPlan = () => blocked('PLAN_REQUIRED', 'Choose a plan to make changes in this workspace. You can still view existing records.');

export async function requireActivePlan(companyId, now = new Date()) {
  const payment = await activePayment(companyId, now);
  if (!payment) throw noPlan();
  return plans[payment.plan];
}

export async function billingOverview(companyId, isAdmin, now = new Date()) {
  const { id, day } = usageKey(companyId, now);
  const [active, usage, pending, history] = await Promise.all([
    activePayment(companyId, now),
    InvoiceUsage.findById(id).lean(),
    isAdmin ? PlanPayment.find({ companyId, status: 'pending', endsAt: { $gt: now },
      $or: [{ linkExpiresAt: null }, { linkExpiresAt: { $gt: now } }] }).sort({ createdAt: -1 }).limit(10).lean() : [],
    isAdmin ? PlanPayment.find({ companyId, status: 'paid' }).sort({ paidAt: -1 }).limit(12).lean() : [],
  ]);
  const describe = p => ({ plan: p.plan, amountPaise: p.amountPaise, startsAt: p.startsAt, endsAt: p.endsAt });
  return {
    companyId, plan: active ? plans[active.plan] : null, endsAt: active?.endsAt || null,
    usage: { today: usage?.days?.[day] || 0, month: usage?.total || 0 },
    canManagePayment: isAdmin,
    quotes: pending.map(p => ({ ...describe(p), id: p._id, checkoutUrl: p.checkoutUrl })),
    payments: history.map(p => ({ ...describe(p), receipt: p.receipt, paidAt: p.paidAt })),
  };
}

export async function reserveInvoice(companyId, now = new Date()) {
  const plan = await requireActivePlan(companyId, now);
  const { id, day } = usageKey(companyId, now);
  const field = 'days.' + day;
  // Use MongoDB's built-in unique _id index, including on standalone servers.
  try {
    await InvoiceUsage.updateOne({ _id: id }, { $setOnInsert: { total: 0 } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const { modifiedCount } = await InvoiceUsage.updateOne({
    _id: id, total: { $lt: plan.monthly },
    $or: [{ [field]: { $exists: false } }, { [field]: { $lt: plan.daily } }],
  }, { $inc: { total: 1, [field]: 1 } });
  if (modifiedCount) return { id, field };
  const usage = await InvoiceUsage.findById(id).lean();
  if (usage?.total >= plan.monthly) throw blocked('PLAN_MONTH_LIMIT', 'This workspace has reached its monthly invoice limit. Choose a higher allowance or issue the invoice next month.');
  throw blocked('PLAN_DAY_LIMIT', 'This workspace has reached its daily invoice limit. Choose a higher allowance or issue the invoice tomorrow.');
}

export function releaseInvoice({ id, field }) {
  return InvoiceUsage.updateOne({ _id: id, [field]: { $gt: 0 } }, { $inc: { total: -1, [field]: -1 } });
}
