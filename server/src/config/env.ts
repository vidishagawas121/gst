import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverEnvPath = process.env.ENV_FILE
  ? path.resolve(process.env.ENV_FILE)
  : path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');

dotenv.config({ path: serverEnvPath });
dotenv.config({ path: rootEnvPath });

const isVercel = Boolean(process.env.VERCEL);
const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const DEV_JWT_FALLBACK = 'dev_gst_ply_erp_secret_key_2026_change_in_prod';
const PLACEHOLDER_SECRETS = new Set([
  DEV_JWT_FALLBACK,
  'change_this_to_a_strong_random_secret_in_production',
  'your_jwt_secret_here',
]);

const jwtSecret = (process.env.JWT_SECRET || (isProduction ? '' : DEV_JWT_FALLBACK)).trim();
const mongoUri = (
  process.env.MONGODB_URI || (isProduction ? '' : 'mongodb://127.0.0.1:27017/gst_ply_erp')
).trim();

if (isProduction) {
  if (!mongoUri) {
    throw new Error('[ENV ERROR] MONGODB_URI must be set in environment when NODE_ENV=production.');
  }
  if (!jwtSecret || PLACEHOLDER_SECRETS.has(jwtSecret) || jwtSecret.length < 16) {
    throw new Error(
      '[ENV ERROR] JWT_SECRET must be set to a strong secret (min 16 chars) when NODE_ENV=production.',
    );
  }
}

const rawClientUrls = (process.env.CORS_ORIGIN || process.env.CLIENT_URL || (isProduction ? '' : 'http://localhost:5173'))
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (process.env.VERCEL_URL) rawClientUrls.push(`https://${process.env.VERCEL_URL}`);
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  rawClientUrls.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}

const parseTrustProxy = (val?: string): boolean | number | string => {
  if (val === undefined || val === '') return 1;
  if (val === 'true') return true;
  if (val === 'false') return false;
  const num = Number(val);
  return Number.isNaN(num) ? val : num;
};

const publicUrl = (process.env.PUBLIC_URL || rawClientUrls.find((u) => u !== '*') || '')
  .trim()
  .replace(/\/+$/, '');

export const env = {
  port: Number(process.env.PORT || 5000),
  host: (process.env.HOST || '0.0.0.0').trim(),
  nodeEnv,
  isProduction,
  isVercel,
  mongoUri,
  mongoMaxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE || 10),
  mongoTimeoutMs: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 10000),
  mongoAutoIndex:
    process.env.MONGO_AUTO_INDEX !== undefined
      ? process.env.MONGO_AUTO_INDEX === 'true'
      : !isProduction,
  mongoDnsServers: (process.env.MONGO_DNS_SERVERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  clientUrl: publicUrl || 'http://localhost:5173',
  clientUrls: Array.from(new Set(rawClientUrls)),
  publicUrl,
  allowVercelOrigins: process.env.ALLOW_VERCEL_ORIGINS === 'true' || isVercel,
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 100),
  bodyLimit: process.env.BODY_LIMIT || '10mb',
  logFormat: process.env.LOG_FORMAT || (isProduction ? 'combined' : 'dev'),
  serveClient: process.env.SERVE_CLIENT !== 'false',
  clientDistDir: process.env.CLIENT_DIST_DIR
    ? path.resolve(process.env.CLIENT_DIST_DIR)
    : path.resolve(__dirname, '../../../client/dist'),
  whatsappApiUrl: process.env.WHATSAPP_API_URL || '',
  whatsappApiToken: process.env.WHATSAPP_API_TOKEN || '',
  uploadsDir: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : isVercel
      ? '/tmp/gst-ply-erp/uploads'
      : path.resolve(__dirname, '../../../uploads'),
  exportsDir: process.env.EXPORTS_DIR
    ? path.resolve(process.env.EXPORTS_DIR)
    : isVercel
      ? '/tmp/gst-ply-erp/exports'
      : path.resolve(__dirname, '../../../exports'),
  autoSeed: process.env.AUTO_SEED !== undefined ? process.env.AUTO_SEED === 'true' : true,
  seed: {
    adminUsername: (process.env.SEED_ADMIN_USERNAME || 'admin').trim(),
    adminPassword: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
    adminFullName: process.env.SEED_ADMIN_FULLNAME || 'Dhanwantari Admin',
    adminEmail: process.env.SEED_ADMIN_EMAIL || 'admin@gstply.local',
    companyName: process.env.SEED_COMPANY_NAME || 'DHANWANTARI PLYWOOD & HARDWARE',
    companyAddress1: process.env.SEED_COMPANY_ADDRESS1 || 'Main Timber & Plywood Market',
    companyAddress2: process.env.SEED_COMPANY_ADDRESS2 || 'Maharashtra',
    companyState: process.env.SEED_COMPANY_STATE || 'Maharashtra',
    companyStateCode: process.env.SEED_COMPANY_STATE_CODE || '27',
    companyGstin: process.env.SEED_COMPANY_GSTIN || '27AIZPN6667P1ZS',
    invoicePrefix: process.env.SEED_INVOICE_PREFIX || 'INV',
  },
  fouriseAdmin: {
    username: (process.env.FOURISE_ADMIN_USERNAME || 'fourise').toLowerCase().trim(),
    password: process.env.FOURISE_ADMIN_PASSWORD || 'Fourise@2026',
    fullName: process.env.FOURISE_ADMIN_FULLNAME || 'Fourise Platform Admin',
    email: process.env.FOURISE_ADMIN_EMAIL || 'superadmin@fourise.in',
  },
};
