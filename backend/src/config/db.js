import mongoose from 'mongoose';

let memoryServer = null;
let usingMemoryDb = false;
let connectionPromise = null;

export const connectDB = async () => {
  // Reuse active connection in serverless warm invocations
  if (mongoose.connection.readyState === 1) {
    return { usingMemoryDb };
  }

  // Share an in-flight connection attempt across concurrent cold-start requests
  if (connectionPromise) {
    return connectionPromise;
  }

  const isServerlessProd = Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
  const uri = process.env.MONGO_URI || (isServerlessProd ? '' : 'mongodb://127.0.0.1:27017/invoicehub');

  if (!uri) {
    throw new Error('MONGO_URI environment variable is required in production');
  }

  connectionPromise = (async () => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10,
      });
      console.log(`MongoDB connected: ${mongoose.connection.host}`);
      usingMemoryDb = false;
      return { usingMemoryDb };
    } catch (err) {
      if (isServerlessProd) {
        connectionPromise = null;
        throw new Error(`MongoDB connection failed: ${err.message}`);
      }
      console.warn(
        `Local MongoDB unavailable (${err.message}). Starting embedded MongoDB Memory Server...`
      );
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      const memUri = memoryServer.getUri();
      await mongoose.connect(memUri);
      usingMemoryDb = true;
      console.log(`Embedded MongoDB connected: ${memUri}`);
      return { usingMemoryDb };
    }
  })();

  try {
    return await connectionPromise;
  } catch (err) {
    connectionPromise = null;
    throw err;
  }
};

export const isMemoryDb = () => usingMemoryDb;

export const closeDB = async () => {
  connectionPromise = null;
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};
