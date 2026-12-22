import type { IncomingMessage, ServerResponse } from 'node:http';
import { connectDB } from '../server/dist/config/db.js';
import { createApp } from '../server/dist/app.js';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await connectDB();
  return app(req as any, res as any);
}
