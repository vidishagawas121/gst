import type { IncomingMessage, ServerResponse } from 'node:http';
import { connectDB } from '../server/dist/config/db.js';
import { createApp } from '../server/dist/app.js';
import { ensurePlatformDefaults } from '../server/dist/services/platformService.js';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await connectDB();
  await ensurePlatformDefaults();
  return app(req as any, res as any);
}
