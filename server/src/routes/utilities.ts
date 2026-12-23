import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import { z } from 'zod';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { AuditLog, Backup, NotificationLog } from '../models/SystemModels.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Product } from '../models/Product.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { createDatabaseBackup, restoreDatabaseBackup } from '../services/backupService.js';
import { logAudit } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { assertCanUseEnterpriseTools } from '../services/planLimitsService.js';
import { env } from '../config/env.js';

const router = Router();
router.use(authenticate);

fs.mkdirSync(env.uploadsDir, { recursive: true });
const csvUpload = multer({
  dest: env.uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 },
});

// Global Search across Customers, Suppliers, Products, Invoices
router.get(
  '/search',
  requireContext,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) return res.json({ success: true, data: { customers: [], suppliers: [], products: [], invoices: [] } });
    const regex = { $regex: q, $options: 'i' };
    const [customers, suppliers, products, invoices] = await Promise.all([
      Customer.find({ companyId: req.companyId, $or: [{ name: regex }, { code: regex }, { gstin: regex }] }).limit(5).lean(),
      Supplier.find({ companyId: req.companyId, $or: [{ name: regex }, { code: regex }] }).limit(5).lean(),
      Product.find({ companyId: req.companyId, $or: [{ name: regex }, { productCode: regex }, { hsnCode: regex }] }).limit(6).lean(),
      SalesInvoice.find({ companyId: req.companyId, $or: [{ invoiceNumber: regex }, { customerName: regex }] }).limit(5).lean(),
    ]);
    res.json({ success: true, data: { customers, suppliers, products, invoices } });
  }),
);

// CSV Import (Customers, Suppliers, or Products)
router.post(
  '/import/:entity',
  requireContext,
  requirePermission('settings', 'create'),
  csvUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (req.user?.roleName !== 'Super Admin' && req.companyId) {
      await assertCanUseEnterpriseTools(req.companyId, 'CSV Bulk Data Import');
    }
    if (!req.file) throw new AppError('CSV file is required', 400);
    const entity = String(req.params.entity);
    const raw = fs.readFileSync(req.file.path, 'utf8');
    fs.unlinkSync(req.file.path);

    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new AppError('CSV must have header and at least one row', 400);

    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    let imported = 0;
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const vals = lines[i].split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => (row[h] = vals[idx] || ''));

      try {
        if (entity === 'customers' && row.name) {
          await Customer.findOneAndUpdate(
            { companyId: req.companyId, code: row.code || `C-${Date.now()}-${i}` },
            {
              $setOnInsert: {
                companyId: req.companyId,
                code: row.code || `C-${Date.now()}-${i}`,
                name: row.name,
                phone: row.phone || '',
                gstin: row.gstin || '',
                state: row.state || 'Maharashtra',
                stateCode: row.stateCode || '27',
              },
            },
            { upsert: true },
          );
          imported++;
        } else if (entity === 'suppliers' && row.name) {
          await Supplier.findOneAndUpdate(
            { companyId: req.companyId, code: row.code || `S-${Date.now()}-${i}` },
            {
              $setOnInsert: {
                companyId: req.companyId,
                code: row.code || `S-${Date.now()}-${i}`,
                name: row.name,
                phone: row.phone || '',
                gstin: row.gstin || '',
                state: row.state || 'Maharashtra',
                stateCode: row.stateCode || '27',
              },
            },
            { upsert: true },
          );
          imported++;
        } else if (entity === 'products' && row.name) {
          await Product.findOneAndUpdate(
            { companyId: req.companyId, productCode: row.productCode || `P-${Date.now()}-${i}` },
            {
              $setOnInsert: {
                companyId: req.companyId,
                productCode: row.productCode || `P-${Date.now()}-${i}`,
                name: row.name,
                brand: row.brand || '',
                hsnCode: row.hsnCode || '',
                unit: row.unit || 'Sq.Mtr.',
                salesRate: Number(row.salesRate) || 0,
                purchaseRate: Number(row.purchaseRate) || 0,
                gstPercent: Number(row.gstPercent) || 18,
              },
            },
            { upsert: true },
          );
          imported++;
        }
      } catch (e: any) {
        errors.push(`Row ${i + 1}: ${e.message}`);
      }
    }

    await logAudit({ req, action: 'CSV_IMPORT', module: entity, updatedValues: { imported, errorCount: errors.length } });
    res.json({ success: true, imported, errors });
  }),
);

// Backup & Restore
router.get(
  '/backups',
  requirePermission('settings', 'view'),
  asyncHandler(async (req, res) => {
    if (req.user?.roleName !== 'Super Admin' && req.companyId) {
      await assertCanUseEnterpriseTools(req.companyId, 'Database Backups & Restore');
    }
    const list = await Backup.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/backups',
  requirePermission('settings', 'create'),
  asyncHandler(async (req, res) => {
    if (req.user?.roleName !== 'Super Admin' && req.companyId) {
      await assertCanUseEnterpriseTools(req.companyId, 'Database Backups & Restore');
    }
    const { notes, type } = z.object({ notes: z.string().optional(), type: z.enum(['MANUAL', 'SCHEDULED']).optional() }).parse(req.body || {});
    const backup = await createDatabaseBackup({
      type: type || 'MANUAL',
      userId: req.user?.userId,
      username: req.user?.username,
      notes,
    });
    await logAudit({ req, action: 'BACKUP_CREATE', module: 'backups', recordId: String(backup._id) });
    res.status(201).json({ success: true, data: backup });
  }),
);

router.get(
  '/backups/:id/download',
  requirePermission('settings', 'export'),
  asyncHandler(async (req, res) => {
    const backup = await Backup.findById(req.params.id).lean();
    if (!backup || !fs.existsSync(backup.filePath)) throw new AppError('Backup file not found', 404);
    res.download(backup.filePath, backup.fileName);
  }),
);

router.post(
  '/backups/:id/restore',
  requirePermission('settings', 'approve'),
  asyncHandler(async (req, res) => {
    if (req.user?.roleName !== 'Super Admin' && req.companyId) {
      await assertCanUseEnterpriseTools(req.companyId, 'Database Backups & Restore');
    }
    const { confirm } = z.object({ confirm: z.literal('RESTORE') }).parse(req.body);
    if (confirm !== 'RESTORE') throw new AppError('Explicit RESTORE confirmation required', 400);
    const result = await restoreDatabaseBackup(String(req.params.id));
    await logAudit({ req, action: 'BACKUP_RESTORE', module: 'backups', recordId: String(req.params.id), updatedValues: result.restoredCounts });
    res.json({ success: true, data: result });
  }),
);

// Audit Logs & Notification Logs
router.get(
  '/audit-logs',
  requirePermission('settings', 'view'),
  asyncHandler(async (req, res) => {
    if (req.user?.roleName !== 'Super Admin' && req.companyId) {
      await assertCanUseEnterpriseTools(req.companyId, 'Full Audit Logs & Activity History');
    }
    const limit = Math.min(200, Number(req.query.limit) || 100);
    const logs = await AuditLog.find({}).sort({ timestamp: -1 }).limit(limit).lean();
    res.json({ success: true, data: logs });
  }),
);

router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const logs = await NotificationLog.find(req.companyId ? { companyId: req.companyId } : {})
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ success: true, data: logs });
  }),
);

export default router;
