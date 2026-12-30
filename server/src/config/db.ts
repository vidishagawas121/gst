import dns from 'node:dns';
import mongoose, { ClientSession } from 'mongoose';
import { env } from './env.js';

let transactionsSupported: boolean | null = null;
let connectPromise: Promise<typeof mongoose> | null = null;

export async function connectDB(uri = env.mongoUri): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!connectPromise) {
    if (env.mongoDnsServers.length > 0 && uri.startsWith('mongodb+srv://') && !env.isVercel) {
      dns.setServers(env.mongoDnsServers);
    }
    connectPromise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: env.mongoTimeoutMs,
        maxPoolSize: env.mongoMaxPoolSize,
        autoIndex: env.mongoAutoIndex,
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  await connectPromise;
}

async function detectTransactionSupport(): Promise<boolean> {
  if (transactionsSupported !== null) return transactionsSupported;
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) {
      transactionsSupported = false;
      return false;
    }
    const hello = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }
  return transactionsSupported;
}

/**
 * Executes fn inside a MongoDB transaction when running on a replica set / mongos,
 * and falls back cleanly on standalone local mongod instances.
 */
export async function runWithTransaction<T>(
  fn: (session: ClientSession | undefined) => Promise<T>,
): Promise<T> {
  const canTx = await detectTransactionSupport();
  if (!canTx) {
    return fn(undefined);
  }
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
