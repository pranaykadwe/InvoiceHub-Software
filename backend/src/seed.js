import dotenv from 'dotenv';
import { connectDB, closeDB } from './config/db.js';
import { seedDatabase } from './seedData.js';

dotenv.config();

const run = async () => {
  await connectDB();
  await seedDatabase({ clearExisting: true });
  await closeDB();
  process.exit(0);
};

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
