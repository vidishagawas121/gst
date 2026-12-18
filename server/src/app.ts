import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler } from './utils/errors.js';
import authRoutes from './routes/auth.js';
import companyRoutes from './routes/companies.js';
import masterRoutes from './routes/masters.js';
import salesRoutes from './routes/sales.js';
import purchaseRoutes from './routes/purchases.js';
import inventoryRoutes from './routes/inventory.js';
import accountsRoutes from './routes/accounts.js';
import reportRoutes from './routes/reports.js';
import utilityRoutes from './routes/utilities.js';
import superAdminRoutes from './routes/superadmin.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (env.clientUrls.includes(origin) || origin.endsWith('.vercel.app')) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'gst-ply-erp-server', timestamp: new Date().toISOString() });
  });

  app.use('/uploads', express.static(env.uploadsDir));
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api', masterRoutes);
  app.use('/api/sales', salesRoutes);
  app.use('/api/purchases', purchaseRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/accounts', accountsRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/utilities', utilityRoutes);
  app.use('/api/superadmin', superAdminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: 'API route not found' });
  });

  app.use(errorHandler);
  return app;
}
