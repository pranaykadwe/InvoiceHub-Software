import 'dotenv/config';
import { hosted, readOnlyPreview, showcase } from './config/hosting.js';
import express from 'express';
import cors from 'cors';
import { writeRoute } from './storage/writeRoute.js';
import { connectDB } from './config/db.js';
import { billingRoutes, paymentWebhook } from './routes/billing.js';
import authRoutes from './routes/auth.js';
import companyRoutes from './routes/companies.js';
import dashboardRoutes from './routes/dashboard.js';
import invoiceRoutes from './routes/invoices.js';
import salesOrderRoutes from './routes/salesOrders.js';
import paymentRoutes from './routes/payments.js';
import shopRoutes from './routes/shops.js';
import masterRoutes from './routes/masters.js';
import productRoutes from './routes/products.js';
import principalRoutes from './routes/principals.js';
import { salesmenRouter, beatsRouter, vehiclesRouter } from './routes/logistics.js';
import stockRoutes from './routes/stock.js';
import stockInwardRoutes from './routes/stockInward.js';
import reportRoutes from './routes/reports.js';
import creditRoutes from './routes/credit.js';
import notificationRoutes from './routes/notifications.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  : hosted() ? [] : ['http://localhost:5173', 'http://127.0.0.1:5173'];

// Preview URLs change on every deployment. Only trust this deployment's
// Vercel-provided hostnames in addition to explicitly configured origins.
if (process.env.VERCEL_ENV === 'preview') {
  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
    if (host && /^[a-z0-9-]+\.vercel\.app$/i.test(host)) allowedOrigins.push('https://' + host);
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('Origin not allowed'), { statusCode: 403 }));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-company-id'],
  })
);
if (process.env.VERCEL_ENV === 'preview' && !process.env.DATABASE_URL) {
  app.use('/api', (_req, res) => res.status(503).json({
    ok: false,
    code: 'STAGING_DATABASE_PENDING',
    message: 'The staging database is not connected yet. Sign-in is temporarily unavailable.',
  }));
}

app.use('/api/billing/webhook', express.raw({ type: 'application/json', limit: '256kb' }));
app.use(express.json({ limit: '5mb' }));

// During migration checks the preview may read records and log in, but must
// not accept new data until traffic is intentionally switched to the new API.
if (readOnlyPreview()) {
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) ||
        (req.method === 'POST' && req.path === '/auth/login')) return next();
    res.status(503).json({ message: showcase() ? 'This demo is read-only. No changes were saved.' : 'This migration preview is read-only.' });
  });
}

let ready;
function ensureInitialized() {
  return ready ??= connectDB().catch(error => { ready = undefined; throw error; });
}

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'InvoiceHub API', status: 'running' });
});

app.get('/api/health', async (req, res, next) => {
  try {
    if (ready) await connectDB();
    else await ensureInitialized();
    res.json({
      ok: true,
      service: 'InvoiceHub API',
      database: 'postgresql',
      ...(showcase() && { showcase: true }),
    });
  } catch (err) {
    next(err);
  }
});

// Ensure the PostgreSQL schema is ready on every serverless /api invocation
app.use('/api', async (req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

// The API handlers use status/json; wrap the final business action only,
// after authentication and company selection have completed.
for (const router of [invoiceRoutes, salesOrderRoutes, paymentRoutes, creditRoutes, shopRoutes,
  masterRoutes, productRoutes, principalRoutes, salesmenRouter, beatsRouter, vehiclesRouter,
  stockRoutes, stockInwardRoutes, reportRoutes, companyRoutes, authRoutes]) {
  for (const layer of router.stack) {
    const route = layer.route;
    if (!route || !['post','put','patch','delete'].some(method => route.methods[method])) continue;
    if (router === authRoutes && !['/register','/reset-password'].includes(route.path)) continue;
    const action = route.stack.at(-1);
    action.handle = writeRoute(action.handle);
  }
}

app.post('/api/billing/webhook', paymentWebhook);
app.use('/api/billing', billingRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/orders', salesOrderRoutes);
app.use('/api/sales-orders', salesOrderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/credit', creditRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/clients', shopRoutes);
app.use('/api/masters', masterRoutes);
app.use('/api/products', productRoutes);
app.use('/api/principals', principalRoutes);
app.use('/api/salesmen', salesmenRouter);
app.use('/api/beats', beatsRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/stock', stockRoutes);
app.use('/api/stock-inward', stockInwardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/daily-reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api', (req, res) => res.status(404).json({ message: 'Unknown API route' }));

app.use((err, req, res, next) => {
  if (err.billingCode) return res.status(err.statusCode).json({ code: err.billingCode, message: err.message });
  if (err.code && /^[0-9A-Z]{5}$/.test(err.code)) {
    console.error('PostgreSQL operation failed', err.code);
    return res.status(500).json({ message: 'Database operation failed' });
  }
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({ message: messages.join(', ') || 'Validation failed' });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return res.status(409).json({ message: `Duplicate ${field} already exists` });
  }
  const status = err.statusCode || 500;
  // Preserve intentional non-500 application responses, including provider
  // unavailability, but do not expose unexpected internal error messages.
  if (status === 500) console.error('Unexpected request failure:', err.name);
  res.status(status).json({
    message: status === 500 ? 'Internal server error' : (err.message || 'Request failed'),
  });
});

// Run standalone HTTP server locally; on Vercel Serverless Functions, export app only
if (!process.env.VERCEL) {
  app.listen(PORT, process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'), () => {
    console.log(`InvoiceHub API server listening on http://localhost:${PORT}`);
  });
  ensureInitialized().catch((err) => {
    console.error('Failed to initialize PostgreSQL', err.code || err.name);
  });
}

export default app;
