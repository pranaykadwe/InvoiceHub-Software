import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB, isMemoryDb } from './config/db.js';
import authRoutes from './routes/auth.js';
import companyRoutes from './routes/companies.js';
import dashboardRoutes from './routes/dashboard.js';
import invoiceRoutes from './routes/invoices.js';
import salesOrderRoutes from './routes/salesOrders.js';
import paymentRoutes from './routes/payments.js';
import shopRoutes from './routes/shops.js';
import masterRoutes from './routes/masters.js';
import stockRoutes from './routes/stock.js';
import stockInwardRoutes from './routes/stockInward.js';
import reportRoutes from './routes/reports.js';
import notificationRoutes from './routes/notifications.js';
import { seedDatabase } from './seedData.js';
import User from './models/User.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'InvoiceHub API', memoryDb: isMemoryDb() });
});

app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/sales-orders', salesOrderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/masters', masterRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/stock-inward', stockInwardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return res.status(409).json({ message: `Duplicate ${field} already exists` });
  }
  res.status(err.statusCode || 500).json({
    message: err.message || 'Internal server error',
  });
});

const startServer = async () => {
  const { usingMemoryDb } = await connectDB();

  // Auto-seed if using embedded memory DB or if database has no users yet
  const userCount = await User.countDocuments();
  if (usingMemoryDb || (userCount === 0 && process.env.AUTO_SEED_FALLBACK !== 'false')) {
    console.log('No existing data detected. Seeding Demo Company & initial GST dataset...');
    await seedDatabase({ clearExisting: false });
  }

  app.listen(PORT, () => {
    console.log(`InvoiceHub API server listening on http://localhost:${PORT}`);
  });
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
