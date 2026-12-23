import { Types } from 'mongoose';
import { Company } from '../models/Company.js';
import { DEFAULT_SUBSCRIPTION_PLANS, SubscriptionPlan } from '../models/SubscriptionPlan.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { Warehouse } from '../models/CatalogMasters.js';
import { ensurePlatformDefaults } from './platformService.js';
import { AppError } from '../utils/errors.js';

export interface PlanEntitlements {
  allowSplitPayment: boolean;
  allowMultiGodown: boolean;
  allowMultiCompany: boolean;
  allowAuditAndBackups: boolean;
}

export interface CompanyPlanUsage {
  planCode: string;
  planName: string;
  billingCycle: string;
  status: string;
  expiresAt: string | null;
  isExpired: boolean;
  billsUsedThisMonth: number;
  maxInvoicesPerMonth: number;
  billsRemaining: number | null;
  isBillLimitReached: boolean;
  usersUsed: number;
  maxUsers: number;
  usersRemaining: number | null;
  isUserLimitReached: boolean;
  warehousesCount: number;
  features: PlanEntitlements;
}

export function getPlanEntitlements(planCode?: string): PlanEntitlements {
  const code = String(planCode || 'TRIAL').toUpperCase().trim();
  if (code === 'ENTERPRISE') {
    return {
      allowSplitPayment: true,
      allowMultiGodown: true,
      allowMultiCompany: true,
      allowAuditAndBackups: true,
    };
  }
  if (code === 'GROWTH') {
    return {
      allowSplitPayment: true,
      allowMultiGodown: true,
      allowMultiCompany: false,
      allowAuditAndBackups: false,
    };
  }
  if (code === 'TRIAL') {
    return {
      allowSplitPayment: true,
      allowMultiGodown: true,
      allowMultiCompany: false,
      allowAuditAndBackups: true,
    };
  }
  // STARTER (and fallback)
  return {
    allowSplitPayment: false,
    allowMultiGodown: false,
    allowMultiCompany: false,
    allowAuditAndBackups: false,
  };
}

export async function getCompanyPlanUsage(companyId: Types.ObjectId | string): Promise<CompanyPlanUsage> {
  await ensurePlatformDefaults();
  const compObjId = new Types.ObjectId(String(companyId));
  const company = await Company.findById(compObjId).select('subscription isActive').lean();
  if (!company) {
    throw new AppError('Company not found', 404);
  }

  const sub = company.subscription || {
    planCode: 'TRIAL',
    planName: '14-Day Free Trial',
    billingCycle: 'TRIAL',
    status: 'TRIAL',
    expiresAt: null,
  };
  const planCode = String(sub.planCode || 'TRIAL').toUpperCase().trim();
  const plan =
    (await SubscriptionPlan.findOne({ code: planCode }).lean()) ||
    DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.code === planCode) ||
    DEFAULT_SUBSCRIPTION_PLANS[0];

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const superRole = await Role.findOne({ name: 'Super Admin' }).select('_id').lean();
  const userFilter: Record<string, any> = {
    companyIds: compObjId,
    isActive: true,
  };
  if (superRole?._id) {
    userFilter.roleId = { $ne: superRole._id };
  }

  const [billsUsedThisMonth, usersUsed, warehousesCount] = await Promise.all([
    SalesInvoice.countDocuments({
      companyId: compObjId,
      status: { $ne: 'CANCELLED' },
      createdAt: { $gte: monthStart },
    }),
    User.countDocuments(userFilter),
    Warehouse.countDocuments({ companyId: compObjId }),
  ]);

  const maxInvoicesPerMonth = Number(plan?.maxInvoicesPerMonth ?? 0);
  const maxUsers = Number(plan?.maxUsers ?? 0);
  const expiresAtDate = sub.expiresAt ? new Date(sub.expiresAt) : null;
  const isExpired = Boolean(expiresAtDate && expiresAtDate.getTime() < Date.now());

  return {
    planCode,
    planName: sub.planName || plan?.name || planCode,
    billingCycle: sub.billingCycle || 'TRIAL',
    status: sub.status || 'TRIAL',
    expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
    isExpired,
    billsUsedThisMonth,
    maxInvoicesPerMonth,
    billsRemaining: maxInvoicesPerMonth > 0 ? Math.max(0, maxInvoicesPerMonth - billsUsedThisMonth) : null,
    isBillLimitReached: maxInvoicesPerMonth > 0 && billsUsedThisMonth >= maxInvoicesPerMonth,
    usersUsed,
    maxUsers,
    usersRemaining: maxUsers > 0 ? Math.max(0, maxUsers - usersUsed) : null,
    isUserLimitReached: maxUsers > 0 && usersUsed >= maxUsers,
    warehousesCount,
    features: getPlanEntitlements(planCode),
  };
}

export async function assertCanCreateSalesInvoice(
  companyId: Types.ObjectId | string,
  paymentMode?: string,
): Promise<CompanyPlanUsage> {
  const usage = await getCompanyPlanUsage(companyId);
  if (usage.isExpired) {
    throw new AppError(
      `Your ${usage.planName} plan has expired. Please upgrade or renew your subscription to create new bills.`,
      403,
      {
        code: 'PLAN_EXPIRED',
        planCode: usage.planCode,
        planName: usage.planName,
      },
    );
  }
  if (usage.isBillLimitReached) {
    throw new AppError(
      `Monthly bill limit reached (${usage.billsUsedThisMonth}/${usage.maxInvoicesPerMonth} bills used this month on ${usage.planName}). Upgrade your plan for unlimited billing.`,
      403,
      {
        code: 'PLAN_LIMIT_REACHED',
        limitType: 'INVOICES',
        planCode: usage.planCode,
        planName: usage.planName,
        currentCount: usage.billsUsedThisMonth,
        limit: usage.maxInvoicesPerMonth,
      },
    );
  }
  if (paymentMode === 'SPLIT' && !usage.features.allowSplitPayment) {
    throw new AppError(
      `Split Payment is included in Business Growth and Enterprise Suite plans. Upgrade from ${usage.planName} to use Split Pay.`,
      403,
      {
        code: 'PLAN_FEATURE_LOCKED',
        requiredPlan: 'GROWTH',
        planCode: usage.planCode,
        planName: usage.planName,
      },
    );
  }
  return usage;
}

export async function assertCanAddActiveUser(companyId: Types.ObjectId | string): Promise<CompanyPlanUsage> {
  const usage = await getCompanyPlanUsage(companyId);
  if (usage.isExpired) {
    throw new AppError(
      `Your ${usage.planName} plan has expired. Renew or upgrade your plan to add or activate users.`,
      403,
      { code: 'PLAN_EXPIRED', planCode: usage.planCode, planName: usage.planName },
    );
  }
  if (usage.isUserLimitReached) {
    throw new AppError(
      `Staff user limit reached (${usage.usersUsed}/${usage.maxUsers} active users on ${usage.planName}). Upgrade your plan to add more users.`,
      403,
      {
        code: 'PLAN_LIMIT_REACHED',
        limitType: 'USERS',
        planCode: usage.planCode,
        planName: usage.planName,
        currentCount: usage.usersUsed,
        limit: usage.maxUsers,
      },
    );
  }
  return usage;
}

export async function assertCanAddWarehouse(companyId: Types.ObjectId | string): Promise<CompanyPlanUsage> {
  const usage = await getCompanyPlanUsage(companyId);
  if (!usage.features.allowMultiGodown && usage.warehousesCount >= 1) {
    throw new AppError(
      `Multi-Godown inventory requires Business Growth or Enterprise Suite (${usage.planName} supports 1 warehouse). Upgrade your plan to add more warehouses.`,
      403,
      {
        code: 'PLAN_FEATURE_LOCKED',
        requiredPlan: 'GROWTH',
        planCode: usage.planCode,
        planName: usage.planName,
      },
    );
  }
  return usage;
}

export async function assertCanCreateCompany(
  companyId: Types.ObjectId | string | undefined,
  currentCompaniesCount: number,
): Promise<void> {
  if (!companyId || currentCompaniesCount === 0) return;
  const usage = await getCompanyPlanUsage(companyId);
  if (!usage.features.allowMultiCompany) {
    throw new AppError(
      `Multi-company / multi-branch management requires Enterprise Suite (${usage.planName} supports 1 company). Upgrade your plan to add more companies.`,
      403,
      {
        code: 'PLAN_FEATURE_LOCKED',
        requiredPlan: 'ENTERPRISE',
        planCode: usage.planCode,
        planName: usage.planName,
      },
    );
  }
}

export async function assertCanUseEnterpriseTools(
  companyId: Types.ObjectId | string,
  featureLabel: string,
): Promise<void> {
  const usage = await getCompanyPlanUsage(companyId);
  if (!usage.features.allowAuditAndBackups) {
    throw new AppError(
      `${featureLabel} is available on the Enterprise Suite plan (or Free Trial). Upgrade your plan from ${usage.planName} to access this feature.`,
      403,
      {
        code: 'PLAN_FEATURE_LOCKED',
        requiredPlan: 'ENTERPRISE',
        planCode: usage.planCode,
        planName: usage.planName,
      },
    );
  }
}
