import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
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
  app.set('trust proxy', env.trustProxy);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors((req, cb) => {
      const origin = req.headers.origin;
      if (!origin || env.clientUrls.includes('*')) {
        return cb(null, { origin: true, credentials: true });
      }
      const normalizedOrigin = origin.replace(/\/+$/, '');
      if (env.clientUrls.includes(normalizedOrigin)) {
        return cb(null, { origin: true, credentials: true });
      }
      if (env.allowVercelOrigins && normalizedOrigin.endsWith('.vercel.app')) {
        return cb(null, { origin: true, credentials: true });
      }
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      if (reqHost) {
        try {
          if (new URL(normalizedOrigin).host === reqHost) {
            return cb(null, { origin: true, credentials: true });
          }
        } catch {
          // ignore malformed Origin header
        }
      }
      return cb(null, { origin: false });
    }),
  );

  app.use(express.json({ limit: env.bodyLimit }));
  app.use(express.urlencoded({ extended: true, limit: env.bodyLimit }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.logFormat));
  }

  const authLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/health', (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
      status: dbConnected ? 'ok' : 'degraded',
      service: 'gst-ply-erp-server',
      env: env.nodeEnv,
      dbConnected,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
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

  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, message: 'API route not found' });
  });
  app.use('/uploads', (_req, res) => {
    res.status(404).json({ success: false, message: 'Uploaded file not found' });
  });

  const clientIndex = path.join(env.clientDistDir, 'index.html');
  if (!env.isVercel && env.serveClient && fs.existsSync(clientIndex)) {
    app.use(
      express.static(env.clientDistDir, {
        maxAge: env.isProduction ? '7d' : 0,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(clientIndex);
    });
  } else {
    app.use((_req, res) => {
      res.status(404).json({ success: false, message: 'API route not found' });
    });
  }

  app.use(errorHandler);
  return app;
}
