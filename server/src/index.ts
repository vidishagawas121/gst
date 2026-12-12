import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { ensureSeedData } from './scripts/seed.js';

async function start() {
  await connectDB();
  await ensureSeedData();
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`GST Ply ERP Server running on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
