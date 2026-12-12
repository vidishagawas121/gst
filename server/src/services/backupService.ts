import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Backup } from '../models/SystemModels.js';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Brand, ProductType, Size, Warehouse } from '../models/CatalogMasters.js';
import { Product } from '../models/Product.js';
import { InvoiceCounter, StockMovement } from '../models/StockMovement.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { SalesReturn } from '../models/SalesReturn.js';
import { PurchaseInvoice, PurchaseReturn } from '../models/PurchaseInvoice.js';
import { DeliveryChallan, Estimate, Quotation } from '../models/Quotation.js';
import {
  CustomerLedger,
  JournalEntry,
  Payment,
  Receipt,
  SupplierLedger,
  Voucher,
} from '../models/AccountingModels.js';
import { Setting } from '../models/SystemModels.js';
import { AppError } from '../utils/errors.js';

const MODEL_MAP: Record<string, mongoose.Model<any>> = {
  companies: Company,
  financialYears: FinancialYear,
  roles: Role,
  users: User,
  customers: Customer,
  suppliers: Supplier,
  brands: Brand,
  productTypes: ProductType,
  sizes: Size,
  warehouses: Warehouse,
  products: Product,
  stockMovements: StockMovement,
  invoiceCounters: InvoiceCounter,
  salesInvoices: SalesInvoice,
  salesReturns: SalesReturn,
  purchaseInvoices: PurchaseInvoice,
  purchaseReturns: PurchaseReturn,
  quotations: Quotation,
  estimates: Estimate,
  deliveryChallans: DeliveryChallan,
  customerLedgers: CustomerLedger,
  supplierLedgers: SupplierLedger,
  payments: Payment,
  receipts: Receipt,
  vouchers: Voucher,
  journalEntries: JournalEntry,
  settings: Setting,
};

export async function createDatabaseBackup(params: {
  type?: 'MANUAL' | 'SCHEDULED';
  userId?: string;
  username?: string;
  notes?: string;
}) {
  fs.mkdirSync(env.exportsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `erp-backup-${stamp}.json`;
  const filePath = path.join(env.exportsDir, fileName);

  const data: Record<string, unknown[]> = {};
  const collectionCounts: Record<string, number> = {};

  for (const [key, Model] of Object.entries(MODEL_MAP)) {
    const docs = await Model.find({}).lean();
    data[key] = docs;
    collectionCounts[key] = docs.length;
  }

  const payload = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    collectionCounts,
    data,
  };

  const json = JSON.stringify(payload, null, 2);
  fs.writeFileSync(filePath, json, 'utf8');
  const stats = fs.statSync(filePath);

  const backupRecord = await Backup.create({
    fileName,
    filePath,
    sizeBytes: stats.size,
    collectionCounts,
    type: params.type || 'MANUAL',
    status: 'COMPLETED',
    createdBy: params.userId,
    createdByName: params.username || 'system',
    notes: params.notes || '',
  });

  return backupRecord;
}

export async function restoreDatabaseBackup(backupId: string) {
  const record = await Backup.findById(backupId);
  if (!record || !fs.existsSync(record.filePath)) {
    throw new AppError('Backup file not found on disk', 404);
  }

  const raw = fs.readFileSync(record.filePath, 'utf8');
  const parsed = JSON.parse(raw) as { data?: Record<string, unknown[]> };
  if (!parsed?.data) {
    throw new AppError('Invalid backup payload format', 400);
  }

  const restoredCounts: Record<string, number> = {};
  for (const [key, Model] of Object.entries(MODEL_MAP)) {
    const rows = parsed.data[key];
    if (!Array.isArray(rows)) continue;
    await Model.deleteMany({});
    if (rows.length > 0) {
      await Model.insertMany(rows, { ordered: false });
    }
    restoredCounts[key] = rows.length;
  }

  record.status = 'RESTORED';
  await record.save();
  return { backupId: record._id, restoredCounts };
}
