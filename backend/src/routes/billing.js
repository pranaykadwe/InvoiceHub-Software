import express from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { authenticate, requireCompanyScope } from '../middleware/auth.js';
import PlanPayment from '../models/PlanPayment.js';
import { billingOverview } from '../services/billing.js';

export const billingRoutes = express.Router();
billingRoutes.get('/', authenticate, requireCompanyScope, async (req, res, next) => {
  try {
    res.set('Cache-Control', 'private, no-store').json(await billingOverview(req.companyId, req.user.role === 'admin'));
  } catch (err) { next(err); }
});

export function verifyWebhook(body, signature, secret) {
  if (!Buffer.isBuffer(body) || !/^[a-f0-9]{64}$/i.test(signature || '')) return false;
  const expected = createHmac('sha256', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export async function applyPaymentEvent(event) {
  const link = event.payload?.payment_link?.entity;
  if (!link?.id || typeof link.id !== 'string') return;
  const pending = { _id: link.id, status: 'pending' };
  if (event.event === 'payment_link.cancelled' || event.event === 'payment_link.expired') {
    const status = event.event.split('.')[1];
    if (link.status === status) await PlanPayment.updateOne(pending, { $set: { status } });
    return;
  }
  if (event.event !== 'payment_link.paid') return;
  const payment = event.payload?.payment?.entity;
  if (link.status !== 'paid' || link.currency !== 'INR' || link.amount_paid !== link.amount ||
      !Number.isSafeInteger(link.amount) || link.amount <= 0 || !payment?.id ||
      payment.currency !== 'INR' || payment.status !== 'captured' || payment.amount !== link.amount) return;
  await PlanPayment.updateOne({ ...pending, amountPaise: link.amount }, { $set: {
    status: 'paid', paidAt: new Date(payment.created_at * 1000), receipt: payment.id,
  } });
}

export async function paymentWebhook(req, res, next) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.sendStatus(503);
  if (!verifyWebhook(req.body, req.get('x-razorpay-signature'), secret)) return res.sendStatus(400);
  try {
    await applyPaymentEvent(JSON.parse(req.body.toString('utf8')));
    res.sendStatus(200);
  } catch (err) { next(err); }
}
