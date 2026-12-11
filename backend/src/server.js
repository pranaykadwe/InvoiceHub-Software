import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { connectDB, isMemoryDb } from './config/db.js';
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
import { seedDatabase } from './seedData.js';
import User from './models/User.js';
import Principal from './models/Principal.js';

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  : '*';

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins === '*' || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-company-id'],
  })
);
app.use('/api/billing/webhook', express.raw({ type: 'application/json', limit: '256kb' }));
app.use(express.json({ limit: '5mb' }));

let initPromise = null;
const ensureInitialized = async () => {
  if (mongoose.connection.readyState === 1 && initPromise) {
    return initPromise;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const { usingMemoryDb } = await connectDB();
      const userCount = await User.countDocuments();
      if (usingMemoryDb || (userCount === 0 && process.env.AUTO_SEED_FALLBACK !== 'false')) {
        console.log('No existing data detected. Seeding Demo Company & initial GST dataset...');
        await seedDatabase({ clearExisting: false });
      }
      await Principal.updateMany(
        { $or: [{ nextInvoiceNo: null }, { nextInvoiceNo: { $exists: false } }] },
        { $set: { nextInvoiceNo: 1 } }
      );
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
};

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'InvoiceHub API', status: 'running' });
});

app.get('/api/health', async (req, res, next) => {
  try {
    await ensureInitialized();
    res.json({
      ok: true,
      service: 'InvoiceHub API',
      memoryDb: isMemoryDb(),
      dbReadyState: mongoose.connection.readyState,
    });
  } catch (err) {
    next(err);
  }
});

// Ensure MongoDB connection is ready on every serverless /api invocation
app.use('/api', async (req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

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

app.use((err, req, res, next) => {
  if (err.billingCode) return res.status(err.statusCode).json({ code: err.billingCode, message: err.message });
  console.error(err);
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({ message: messages.join(', ') || 'Validation failed' });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return res.status(409).json({ message: `Duplicate ${field} already exists` });
  }
  res.status(err.statusCode || 500).json({
    message: err.message || 'Internal server error',
  });
});

// Run standalone HTTP server locally; on Vercel Serverless Functions, export app only
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`InvoiceHub API server listening on http://localhost:${PORT}`);
  });
  ensureInitialized().catch((err) => {
    console.error('Failed to initialize MongoDB:', err);
  });
}

export default app;
