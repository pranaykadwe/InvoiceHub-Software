import mongoose from 'mongoose';

let memoryServer = null;
let usingMemoryDb = false;

export const connectDB = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/invoicehub';

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log(`MongoDB connected: ${mongoose.connection.host}`);
    usingMemoryDb = false;
    return { usingMemoryDb };
  } catch (err) {
    console.warn(`Local MongoDB unavailable (${err.message}). Starting embedded MongoDB Memory Server...`);
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    usingMemoryDb = true;
    console.log(`Embedded MongoDB connected: ${memUri}`);
    return { usingMemoryDb };
  }
};

export const isMemoryDb = () => usingMemoryDb;

export const closeDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
  }
};
