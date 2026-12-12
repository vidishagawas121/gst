import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isVercel = Boolean(process.env.VERCEL);
const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET || 'dev_gst_ply_erp_secret_key_2026_change_in_prod';

if (nodeEnv === 'production' && !process.env.JWT_SECRET) {
  console.warn('[SECURITY WARNING] JWT_SECRET is not set in production environment!');
}

const rawClientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);

if (process.env.VERCEL_URL) rawClientUrls.push(`https://${process.env.VERCEL_URL}`);
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  rawClientUrls.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  isVercel,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gst_ply_erp',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  clientUrl: rawClientUrls[0] || 'http://localhost:5173',
  clientUrls: Array.from(new Set(rawClientUrls)),
  whatsappApiUrl: process.env.WHATSAPP_API_URL || '',
  whatsappApiToken: process.env.WHATSAPP_API_TOKEN || '',
  uploadsDir: isVercel ? '/tmp/gst-ply-erp/uploads' : path.resolve(__dirname, '../../../uploads'),
  exportsDir: isVercel ? '/tmp/gst-ply-erp/exports' : path.resolve(__dirname, '../../../exports'),
};
