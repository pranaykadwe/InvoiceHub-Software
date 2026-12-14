import Company from './models/Company.js';
import dotenv from 'dotenv';
import { connectDB, closeDB } from './config/db.js';
import { seedDatabase } from './seedData.js';

dotenv.config();

const run = async () => {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname)) {
    throw new Error('Demo seed is limited to a local PostgreSQL instance.');
  }
  await connectDB();
  if (await Company.exists({})) throw new Error('Demo seed requires an empty database.');
  await seedDatabase({ clearExisting: false });
  await closeDB();
  process.exit(0);
};

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
