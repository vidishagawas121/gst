import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { Role, PermissionAction } from '../models/Role.js';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { Warehouse } from '../models/CatalogMasters.js';
import { Setting } from '../models/SystemModels.js';
import {
  backfillLegacyTenantSubscriptions,
  ensureFouriseSuperAdmin,
  ensureSubscriptionPlans,
} from '../services/platformService.js';

const ALL_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'print',
  'export',
  'approve',
  'reports',
];

export const DEFAULT_ROLES = [
  {
    name: 'Super Admin',
    description: 'Unrestricted access to all companies and system controls',
    isSystem: true,
    permissions: [{ module: '*', actions: ALL_ACTIONS }],
  },
  {
    name: 'Company Admin',
    description: 'Full access within assigned companies',
    isSystem: true,
    permissions: [{ module: '*', actions: ALL_ACTIONS }],
  },
  {
    name: 'Accountant',
    description: 'Ledgers, payments, receipts, vouchers, GST & financial reports',
    isSystem: true,
    permissions: [
      { module: 'dashboard', actions: ['view', 'reports'] },
      { module: 'masters', actions: ['view', 'export'] },
      { module: 'sales', actions: ['view', 'print', 'export', 'reports'] },
      { module: 'purchases', actions: ['view', 'create', 'edit', 'print', 'export', 'reports'] },
      { module: 'accounts', actions: ALL_ACTIONS },
      { module: 'gst', actions: ['view', 'export', 'print', 'reports'] },
      { module: 'reports', actions: ['view', 'export', 'print', 'reports'] },
    ],
  },
  {
    name: 'Sales Manager',
    description: 'Full sales, quotations, estimates, challans, returns, and customer masters',
    isSystem: true,
    permissions: [
      { module: 'dashboard', actions: ['view', 'reports'] },
      { module: 'masters', actions: ['view', 'create', 'edit', 'export'] },
      { module: 'sales', actions: ALL_ACTIONS },
      { module: 'inventory', actions: ['view'] },
      { module: 'accounts', actions: ['view', 'create', 'print'] },
      { module: 'reports', actions: ['view', 'export', 'print', 'reports'] },
    ],
  },
  {
    name: 'Sales Executive',
    description: 'Create and print sales invoices, quotations, estimates, and challans',
    isSystem: true,
    permissions: [
      { module: 'dashboard', actions: ['view'] },
      { module: 'masters', actions: ['view', 'create'] },
      { module: 'sales', actions: ['view', 'create', 'print'] },
      { module: 'inventory', actions: ['view'] },
    ],
  },
  {
    name: 'Purchase Manager',
    description: 'Manage suppliers, purchase invoices, and purchase returns',
    isSystem: true,
    permissions: [
      { module: 'dashboard', actions: ['view'] },
      { module: 'masters', actions: ['view', 'create', 'edit'] },
      { module: 'purchases', actions: ALL_ACTIONS },
      { module: 'inventory', actions: ['view'] },
      { module: 'reports', actions: ['view', 'export', 'reports'] },
    ],
  },
  {
    name: 'Inventory Manager',
    description: 'Manage products, stock adjustments, transfers, and warehouses',
    isSystem: true,
    permissions: [
      { module: 'dashboard', actions: ['view'] },
      { module: 'masters', actions: ['view', 'create', 'edit'] },
      { module: 'inventory', actions: ALL_ACTIONS },
      { module: 'reports', actions: ['view', 'export', 'reports'] },
    ],
  },
  {
    name: 'Viewer',
    description: 'Read-only access to dashboards and reports',
    isSystem: true,
    permissions: [
      { module: 'dashboard', actions: ['view'] },
      { module: 'masters', actions: ['view'] },
      { module: 'sales', actions: ['view'] },
      { module: 'purchases', actions: ['view'] },
      { module: 'inventory', actions: ['view'] },
      { module: 'accounts', actions: ['view'] },
      { module: 'gst', actions: ['view'] },
      { module: 'reports', actions: ['view'] },
    ],
  },
];

export async function ensureSeedData() {
  const roleDocs: Record<string, any> = {};
  for (const r of DEFAULT_ROLES) {
    const doc = await Role.findOneAndUpdate(
      { name: r.name },
      { $setOnInsert: r },
      { upsert: true, new: true },
    );
    roleDocs[r.name] = doc;
  }

  let company = await Company.findOne({});
  if (!company) {
    company = await Company.create({
      name: env.seed.companyName,
      addressLine1: env.seed.companyAddress1,
      addressLine2: env.seed.companyAddress2,
      state: env.seed.companyState,
      stateCode: env.seed.companyStateCode,
      gstin: env.seed.companyGstin,
      signatoryLabel: `FOR ${env.seed.companyName}`,
      invoicePrefix: env.seed.invoicePrefix,
      isActive: true,
    });
  }

  const fySpecs = [
    { label: '2021-22', startDate: new Date('2021-04-01'), endDate: new Date('2022-03-31'), isCurrent: false },
    { label: '2022-23', startDate: new Date('2022-04-01'), endDate: new Date('2023-03-31'), isCurrent: false },
    { label: '2023-24', startDate: new Date('2023-04-01'), endDate: new Date('2024-03-31'), isCurrent: false },
    { label: '2024-25', startDate: new Date('2024-04-01'), endDate: new Date('2025-03-31'), isCurrent: false },
    { label: '2025-26', startDate: new Date('2025-04-01'), endDate: new Date('2026-03-31'), isCurrent: false },
    { label: '2026-27', startDate: new Date('2026-04-01'), endDate: new Date('2027-03-31'), isCurrent: true },
  ];
  for (const fy of fySpecs) {
    await FinancialYear.findOneAndUpdate(
      { companyId: company._id, label: fy.label },
      { $setOnInsert: { ...fy, companyId: company._id } },
      { upsert: true, new: true },
    );
  }

  const warehouses = [
    { code: 'SHOWROOM', name: 'Showroom', type: 'SHOWROOM', isDefault: true },
    { code: 'GODOWN1', name: 'Godown 1', type: 'GODOWN', isDefault: false },
    { code: 'GODOWN2', name: 'Godown 2', type: 'GODOWN', isDefault: false },
    { code: 'RACK', name: 'Rack', type: 'RACK', isDefault: false },
    { code: 'THAPPI', name: 'Thappi', type: 'THAPPI', isDefault: false },
  ];
  for (const wh of warehouses) {
    await Warehouse.findOneAndUpdate(
      { companyId: company._id, code: wh.code },
      { $setOnInsert: { ...wh, companyId: company._id } },
      { upsert: true, new: true },
    );
  }

  await Setting.findOneAndUpdate(
    { companyId: company._id },
    { $setOnInsert: { companyId: company._id } },
    { upsert: true, new: true },
  );

  const adminExists = await User.findOne({ username: env.seed.adminUsername });
  if (!adminExists) {
    const hash = await bcrypt.hash(env.seed.adminPassword, 10);
    await User.create({
      username: env.seed.adminUsername,
      fullName: env.seed.adminFullName,
      email: env.seed.adminEmail,
      passwordHash: hash,
      roleId: roleDocs['Company Admin']._id,
      companyIds: [company._id],
      defaultCompanyId: company._id,
      isActive: true,
      mustChangePassword: false,
    });
  }

  await ensureSubscriptionPlans();
  await ensureFouriseSuperAdmin(roleDocs['Super Admin']._id);
  await backfillLegacyTenantSubscriptions();

  return { company, roleDocs };
}

if (process.argv[1]?.includes('seed.ts') || process.argv[1]?.includes('seed.js')) {
  connectDB()
    .then(async () => {
      await ensureSeedData();
      console.log('Seed completed successfully');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed', err);
      process.exit(1);
    });
}
