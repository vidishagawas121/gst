import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { ensureSeedData } from './scripts/seed.js';

async function start() {
  await connectDB();
  if (env.autoSeed) {
    await ensureSeedData();
  }
  const app = createApp();
  const server = app.listen(env.port, env.host, () => {
    const displayHost = env.host === '0.0.0.0' ? 'localhost' : env.host;
    console.log(
      `GST Ply ERP Server (${env.nodeEnv}) running on ${env.publicUrl || `http://${displayHost}:${env.port}`}`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      try {
        await mongoose.connection.close();
      } catch {
        // ignore close errors during shutdown
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
